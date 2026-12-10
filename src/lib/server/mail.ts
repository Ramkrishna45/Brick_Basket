import nodemailer from "nodemailer";

const transporter = nodemailer.createTransport({
  service: "gmail",
  auth: {
    user: process.env.NODEMAILER_EMAIL,
    pass: process.env.NODEMAILER_PASSWORD,
  },
});

export async function sendEmail({
  to,
  subject,
  html,
}: {
  to: string;
  subject: string;
  html: string;
}) {
  try {
    if (!process.env.NODEMAILER_EMAIL || !process.env.NODEMAILER_PASSWORD) {
      console.log(`[MOCK EMAIL to ${to}] Subject: ${subject}`);
      return { success: true };
    }

    const fromEmail = process.env.NODEMAILER_EMAIL;
    const info = await transporter.sendMail({
      from: `"Brick Basket" <${fromEmail}>`,
      to,
      subject,
      html,
    });
    return { success: true, data: info };
  } catch (err) {
    console.error("Email send exception:", err);
    return { error: err instanceof Error ? err.message : "Failed to send email" };
  }
}
