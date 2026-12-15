import nodemailer, { type Transporter } from "nodemailer";
import { env } from "../config/env";

export const mailConfigured = () => !!(env.SMTP_HOST && env.SMTP_USER && env.SMTP_PASSWORD && env.ALERT_EMAIL);

let transporter: Transporter | null = null;
function getTransport() {
  transporter ??= nodemailer.createTransport({
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    secure: env.SMTP_SECURE,
    auth: { user: env.SMTP_USER, pass: env.SMTP_PASSWORD },
  });
  return transporter;
}

export async function sendMail(subject: string, html: string, text: string) {
  if (!mailConfigured()) return false;
  await getTransport().sendMail({
    from: env.SMTP_FROM || env.SMTP_USER,
    to: env.ALERT_EMAIL,
    subject,
    html,
    text,
  });
  return true;
}
