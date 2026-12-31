const Review = require("../models/Review");
const Accuracy = require("../models/Accuracy");
const TurnEval = require("../models/TurnEval");
const { startOfUtcDay } = require("../utils/date");
const {
  HUMAN_HALF_LIFE_DAYS,
  TURN_HALF_LIFE_DAYS,
  compositeAccuracy,
  round1,
} = require("../services/personaEval");

const MAX_REVIEWS = 200;
const MAX_TURNS = 80;
const MS_PER_DAY = 86400000;

const TRAITS = [
  "openness",
  "conscientiousness",
  "extraversion",
  "agreeableness",
  "neuroticism",
];

function decayWeight(createdAt, now, halfLifeDays) {
  const createdMs =
    createdAt instanceof Date
      ? createdAt.getTime()
      : new Date(createdAt).getTime();
  const ageDays = Math.max(0, (now - createdMs) / MS_PER_DAY);
  return Math.exp((-Math.LN2 * ageDays) / halfLifeDays);
}

function aggregateReviews(reviews, now = Date.now()) {
  const traitWeightedSum = {
    openness: 0,
    conscientiousness: 0,
    extraversion: 0,
    agreeableness: 0,
    neuroticism: 0,
  };
  const traitWeightTotal = {
    openness: 0,
    conscientiousness: 0,
    extraversion: 0,
    agreeableness: 0,
    neuroticism: 0,
  };

  let humanFidelitySum = 0;
  let humanFidelityWeight = 0;
  let humanLikenessSum = 0;
  let humanLikenessWeight = 0;

  for (const review of reviews) {
    const weight = decayWeight(review.createdAt, now, HUMAN_HALF_LIFE_DAYS);

    const ratings = review.ratings;
    let ratingSum = 0;
    let ratingCount = 0;
    if (ratings) {
      for (const trait of TRAITS) {
        const raw = ratings[trait];
        if (raw != null) {
          const num = Number(raw);
          if (!Number.isNaN(num)) {
            const score = (num / 10) * 100;
            traitWeightedSum[trait] += score * weight;
            traitWeightTotal[trait] += weight;
            ratingSum += num;
            ratingCount += 1;
          }
        }
      }
    }

    if (ratingCount > 0) {
      const fidelity = (ratingSum / ratingCount / 10) * 100;
      humanFidelitySum += fidelity * weight;
      humanFidelityWeight += weight;
    } else {
      // Preserve legacy recencyWeightedMean(reviews, traitFidelityFromReview, ...)
      // behavior where Number(null) === 0 contributes weight with value 0.
      humanFidelityWeight += weight;
    }

    if (review.overallLikeness != null) {
      const likenessRaw = Number(review.overallLikeness);
      if (!Number.isNaN(likenessRaw)) {
        const likenessScore = (likenessRaw / 10) * 100;
        humanLikenessSum += likenessScore * weight;
        humanLikenessWeight += weight;
      }
    }
  }

  const traitScores = {};
  for (const trait of TRAITS) {
    traitScores[trait] = traitWeightTotal[trait]
      ? round1(traitWeightedSum[trait] / traitWeightTotal[trait])
      : null;
  }

  const humanFidelity = humanFidelityWeight
    ? humanFidelitySum / humanFidelityWeight
    : null;
  const humanLikeness = humanLikenessWeight
    ? humanLikenessSum / humanLikenessWeight
    : null;

  return { traitScores, humanFidelity, humanLikeness };
}

function aggregateTurns(turns, now = Date.now()) {
  let memoryGroundingSum = 0;
  let memoryGroundingWeight = 0;
  let inCharacterSum = 0;
  let inCharacterWeight = 0;

  for (const turn of turns) {
    const weight = decayWeight(turn.createdAt, now, TURN_HALF_LIFE_DAYS);

    const mg = Number(turn.memoryGrounding);
    if (!Number.isNaN(mg)) {
      memoryGroundingSum += mg * weight;
      memoryGroundingWeight += weight;
    }

    const ic = Number(turn.inCharacter);
    if (!Number.isNaN(ic)) {
      inCharacterSum += ic * weight;
      inCharacterWeight += weight;
    }
  }

  return {
    memoryGrounding: memoryGroundingWeight
      ? memoryGroundingSum / memoryGroundingWeight
      : null,
    inCharacter: inCharacterWeight ? inCharacterSum / inCharacterWeight : null,
  };
}

async function recomputeAccuracy(userId) {
  if (!userId) return null;

  const [reviews, turns] = await Promise.all([
    Review.find({ user: userId })
      .sort({ createdAt: -1 })
      .select("ratings overallLikeness createdAt")
      .limit(MAX_REVIEWS)
      .lean(),
    TurnEval.find({ userId })
      .sort({ createdAt: -1 })
      .select("memoryGrounding inCharacter createdAt")
      .limit(MAX_TURNS)
      .lean(),
  ]);

  const now = Date.now();
  const { traitScores, humanFidelity, humanLikeness } = aggregateReviews(
    reviews,
    now,
  );
  const { memoryGrounding, inCharacter } = aggregateTurns(turns, now);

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

  const day = startOfUtcDay();
  return Accuracy.findOneAndUpdate(
    { userId, date: day },
    {
      userId,
      date: day,
      overallScore: composite.overallScore,
      breakdown,
      sampleCounts: {
        reviews: reviews.length,
        turns: turns.length,
      },
      method: "composite-v1",
    },
    { upsert: true, new: true },
  );
}

module.exports = {
  recomputeAccuracy,
  MAX_REVIEWS,
  MAX_TURNS,
  aggregateReviews,
  aggregateTurns,
};
