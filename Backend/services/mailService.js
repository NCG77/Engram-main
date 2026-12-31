const nodemailer = require("nodemailer");

class MailNotConfiguredError extends Error {
  constructor(message = "Email delivery is not configured") {
    super(message);
    this.name = "MailNotConfiguredError";
    this.code = "MAIL_NOT_CONFIGURED";
  }
}

function getMailConfig() {
  const host = String(process.env.SMTP_HOST || "").trim();
  const rawPort = Number(process.env.SMTP_PORT);
  const port = Number.isFinite(rawPort) && rawPort > 0 ? rawPort : 587;
  const secure =
    process.env.SMTP_SECURE !== undefined
      ? String(process.env.SMTP_SECURE).toLowerCase() === "true"
      : port === 465;
  const user = String(process.env.SMTP_USER || "").trim();
  const pass = String(process.env.SMTP_PASS || "");
  const from = String(process.env.SMTP_FROM || user).trim();

  return { host, port, secure, user, pass, from };
}

function isMailConfigured() {
  const { host, from } = getMailConfig();
  return Boolean(host && from);
}

function createTransporter(config = getMailConfig()) {
  const options = {
    host: config.host,
    port: config.port,
    secure: config.secure,
  };
  if (config.user || config.pass) {
    options.auth = {
      user: config.user,
      pass: config.pass,
    };
  }
  return nodemailer.createTransport(options);
}

async function sendPasswordResetEmail({ to, resetUrl }) {
  const config = getMailConfig();
  if (!config.host || !config.from) {
    throw new MailNotConfiguredError();
  }

  const transporter = mailService.createTransporter(config);
  await transporter.sendMail({
    from: config.from,
    to,
    subject: "Reset your Engram password",
    text: [
      "You requested a password reset for your Engram account.",
      "",
      `Reset your password using this link (expires in 1 hour): ${resetUrl}`,
      "",
      "If you did not request this, you can safely ignore this email.",
    ].join("\n"),
    html: `<p>You requested a password reset for your Engram account.</p><p><a href="${resetUrl}">Reset your password</a> (this link expires in 1 hour).</p><p>If you did not request this, you can safely ignore this email.</p>`,
  });
}

const mailService = {
  MailNotConfiguredError,
  getMailConfig,
  isMailConfigured,
  createTransporter,
  sendPasswordResetEmail,
};

module.exports = mailService;
