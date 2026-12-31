const { describe, it, afterEach } = require("node:test");
const assert = require("node:assert/strict");

const Review = require("../models/Review");
const TurnEval = require("../models/TurnEval");
const Accuracy = require("../models/Accuracy");
const {
  recomputeAccuracy,
  MAX_REVIEWS,
  MAX_TURNS,
  aggregateReviews,
  aggregateTurns,
} = require("../controllers/accuracyservice");
const {
  HUMAN_HALF_LIFE_DAYS,
  TURN_HALF_LIFE_DAYS,
  recencyWeightedMean,
  traitFidelityFromReview,
  compositeAccuracy,
  round1,
} = require("../services/personaEval");

const TRAITS = [
  "openness",
  "conscientiousness",
  "extraversion",
  "agreeableness",
  "neuroticism",
];

function legacyCompute(reviews, turns) {
  const traitScores = {};
  for (const trait of TRAITS) {
    const scored = recencyWeightedMean(
      reviews.filter(
        (review) => review.ratings && review.ratings[trait] != null,
      ),
      (review) => (Number(review.ratings[trait]) / 10) * 100,
      (review) => review.createdAt,
      HUMAN_HALF_LIFE_DAYS,
    );
    traitScores[trait] = scored === null ? null : round1(scored);
  }

  const humanFidelity = recencyWeightedMean(
    reviews,
    traitFidelityFromReview,
    (review) => review.createdAt,
    HUMAN_HALF_LIFE_DAYS,
  );
  const humanLikeness = recencyWeightedMean(
    reviews.filter((review) => review.overallLikeness != null),
    (review) => (Number(review.overallLikeness) / 10) * 100,
    (review) => review.createdAt,
    HUMAN_HALF_LIFE_DAYS,
  );
  const memoryGrounding = recencyWeightedMean(
    turns,
    (turn) => turn.memoryGrounding,
    (turn) => turn.createdAt,
    TURN_HALF_LIFE_DAYS,
  );
  const inCharacter = recencyWeightedMean(
    turns,
    (turn) => turn.inCharacter,
    (turn) => turn.createdAt,
    TURN_HALF_LIFE_DAYS,
  );

  const composite = compositeAccuracy({
    humanFidelity,
    humanLikeness: humanLikeness ?? humanFidelity,
    memoryGrounding,
    inCharacter,
  });

  const breakdown = {
    ...Object.fromEntries(
      TRAITS.map((trait) => [trait, traitScores[trait] ?? 0]),
    ),
    humanFidelity: humanFidelity === null ? 0 : round1(humanFidelity),
    humanLikeness: round1(humanLikeness ?? humanFidelity ?? 0),
    memoryGrounding: memoryGrounding === null ? 0 : round1(memoryGrounding),
    inCharacter: inCharacter === null ? 0 : round1(inCharacter),
  };

  return { overallScore: composite.overallScore, breakdown };
}

function makeChainMock(result) {
  const calls = {
    sort: null,
    select: null,
    limit: null,
    lean: false,
  };

  const chain = {
    sort(arg) {
      calls.sort = arg;
      return chain;
    },
    select(arg) {
      calls.select = arg;
      return chain;
    },
    limit(arg) {
      calls.limit = arg;
      return chain;
    },
    lean() {
      calls.lean = true;
      return Promise.resolve(result);
    },
    then(resolve, reject) {
      return Promise.resolve(result).then(resolve, reject);
    },
  };

  return { chain, calls };
}

function generateSyntheticData(reviewCount, turnCount, now) {
  const reviews = [];
  for (let i = 0; i < reviewCount; i++) {
    const ageDays = (i / Math.max(1, reviewCount - 1)) * 60;
    const createdAt = new Date(now - ageDays * 86400000);
    const review = { createdAt };

    if (i % 15 !== 0) {
      review.ratings = {
        openness: (i * 3) % 11,
        conscientiousness: (i * 5 + 1) % 11,
        extraversion: i % 7 === 0 ? undefined : (i * 7 + 2) % 11,
        agreeableness: (i * 2 + 4) % 11,
        neuroticism: i % 9 === 0 ? undefined : (i * 4 + 3) % 11,
      };
    }

    if (i % 6 !== 0) {
      review.overallLikeness = (i * 3 + 5) % 11;
    }

    reviews.push(review);
  }

  const turns = [];
  for (let i = 0; i < turnCount; i++) {
    const ageDays = (i / Math.max(1, turnCount - 1)) * 21;
    turns.push({
      memoryGrounding: (i * 13) % 101,
      inCharacter: 60 + ((i * 7) % 41),
      createdAt: new Date(now - ageDays * 86400000),
    });
  }

  return { reviews, turns };
}

const origReviewFind = Review.find;
const origTurnEvalFind = TurnEval.find;
const origAccuracyFindOneAndUpdate = Accuracy.findOneAndUpdate;

afterEach(() => {
  Review.find = origReviewFind;
  TurnEval.find = origTurnEvalFind;
  Accuracy.findOneAndUpdate = origAccuracyFindOneAndUpdate;
});

describe("Review schema indexes", () => {
  it("defines a compound index on { user: 1, createdAt: -1 }", () => {
    const indexes = Review.schema.indexes();
    const hasCompoundIndex = indexes.some(
      ([fields]) => fields.user === 1 && fields.createdAt === -1,
    );
    assert.equal(
      hasCompoundIndex,
      true,
      `Expected compound index { user: 1, createdAt: -1 }, found: ${JSON.stringify(indexes)}`,
    );
  });
});

describe("recomputeAccuracy query regression checks", () => {
  it("returns null without querying when userId is missing", async () => {
    let queried = false;
    Review.find = () => {
      queried = true;
      throw new Error("Should not query");
    };
    const result = await recomputeAccuracy(null);
    assert.equal(result, null);
    assert.equal(queried, false);
  });

  it("applies .sort(), .select(), .limit(), and .lean() to Review.find and TurnEval.find", async () => {
    const now = Date.now();
    const { reviews, turns } = generateSyntheticData(10, 5, now);

    const reviewMock = makeChainMock(reviews);
    const turnMock = makeChainMock(turns);
    let reviewQueryFilter = null;
    let turnQueryFilter = null;
    let savedDoc = null;

    Review.find = (filter) => {
      reviewQueryFilter = filter;
      return reviewMock.chain;
    };
    TurnEval.find = (filter) => {
      turnQueryFilter = filter;
      return turnMock.chain;
    };
    Accuracy.findOneAndUpdate = async (_filter, update) => {
      savedDoc = update;
      return update;
    };

    const userId = "507f1f77bcf86cd799439011";
    const result = await recomputeAccuracy(userId);

    assert.deepEqual(reviewQueryFilter, { user: userId });
    assert.deepEqual(reviewMock.calls.sort, { createdAt: -1 });
    assert.equal(
      reviewMock.calls.select,
      "ratings overallLikeness createdAt",
      "Review.find must project only ratings, overallLikeness, and createdAt",
    );
    assert.equal(
      reviewMock.calls.limit,
      MAX_REVIEWS,
      `Review.find must bound results with .limit(${MAX_REVIEWS})`,
    );
    assert.equal(
      reviewMock.calls.lean,
      true,
      "Review.find must call .lean()",
    );

    assert.deepEqual(turnQueryFilter, { userId });
    assert.deepEqual(turnMock.calls.sort, { createdAt: -1 });
    assert.equal(
      turnMock.calls.select,
      "memoryGrounding inCharacter createdAt",
      "TurnEval.find must project only memoryGrounding, inCharacter, and createdAt",
    );
    assert.equal(
      turnMock.calls.limit,
      MAX_TURNS,
      `TurnEval.find must bound results with .limit(${MAX_TURNS})`,
    );
    assert.equal(
      turnMock.calls.lean,
      true,
      "TurnEval.find must call .lean()",
    );

    assert.equal(result, savedDoc);
    assert.deepEqual(result.sampleCounts, { reviews: 10, turns: 5 });
    assert.equal(result.method, "composite-v1");
  });
});

describe("single-pass accuracy equivalence against legacy multi-pass logic", () => {
  const cases = [
    {
      name: "empty reviews and empty turns",
      reviews: [],
      turns: [],
    },
    {
      name: "zero-valued ratings and turns",
      reviews: [
        {
          ratings: {
            openness: 0,
            conscientiousness: 0,
            extraversion: 0,
            agreeableness: 0,
            neuroticism: 0,
          },
          overallLikeness: 0,
          createdAt: new Date(Date.now() - 86400000),
        },
      ],
      turns: [
        {
          memoryGrounding: 0,
          inCharacter: 0,
          createdAt: new Date(Date.now() - 86400000),
        },
      ],
    },
    {
      name: "reviews with partial traits, likeness-only, and ratings-only",
      reviews: [
        {
          ratings: { openness: 9, conscientiousness: 7 },
          overallLikeness: 8,
          createdAt: new Date(Date.now() - 1 * 86400000),
        },
        {
          overallLikeness: 6,
          createdAt: new Date(Date.now() - 5 * 86400000),
        },
        {
          ratings: {
            openness: 5,
            extraversion: 8,
            agreeableness: 9,
            neuroticism: 4,
          },
          createdAt: new Date(Date.now() - 14 * 86400000),
        },
      ],
      turns: [
        {
          memoryGrounding: 85.5,
          inCharacter: 100,
          createdAt: new Date(Date.now() - 2 * 86400000),
        },
        {
          memoryGrounding: 42.3,
          inCharacter: 65,
          createdAt: new Date(Date.now() - 10 * 86400000),
        },
      ],
    },
    {
      name: "full bounded window (200 reviews, 80 turns)",
      ...generateSyntheticData(MAX_REVIEWS, MAX_TURNS, Date.now()),
    },
  ];

  for (const testCase of cases) {
    it(`matches legacy multi-pass output for: ${testCase.name}`, async () => {
      // Freeze Date.now so legacy and optimized use the exact same reference timestamp
      const fixedNow = Date.now();
      const origDateNow = Date.now;
      Date.now = () => fixedNow;

      try {
        const expected = legacyCompute(testCase.reviews, testCase.turns);

        const reviewMock = makeChainMock(testCase.reviews);
        const turnMock = makeChainMock(testCase.turns);
        Review.find = () => reviewMock.chain;
        TurnEval.find = () => turnMock.chain;
        Accuracy.findOneAndUpdate = async (_filter, update) => update;

        const actual = await recomputeAccuracy("507f1f77bcf86cd799439011");

        assert.equal(actual.overallScore, expected.overallScore);
        assert.deepEqual(actual.breakdown, expected.breakdown);
      } finally {
        Date.now = origDateNow;
      }
    });
  }

  it("handles ISO string dates identically to Date instances in aggregateReviews and aggregateTurns", () => {
    const now = Date.now();
    const { reviews, turns } = generateSyntheticData(25, 15, now);
    const reviewsIso = reviews.map((r) => ({
      ...r,
      createdAt: r.createdAt.toISOString(),
    }));
    const turnsIso = turns.map((t) => ({
      ...t,
      createdAt: t.createdAt.toISOString(),
    }));

    assert.deepEqual(
      aggregateReviews(reviews, now),
      aggregateReviews(reviewsIso, now),
    );
    assert.deepEqual(
      aggregateTurns(turns, now),
      aggregateTurns(turnsIso, now),
    );
  });
});
