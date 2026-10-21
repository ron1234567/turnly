export type EmailMessage = { to: string; subject: string; text: string };

/**
 * Sends through Resend when RESEND_API_KEY is set; otherwise prints to the server console
 * so the whole flow works locally without an email account.
 */
export async function sendEmail(message: EmailMessage): Promise<void> {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    console.info(`\n[email] to=${message.to}\n[email] subject=${message.subject}\n${message.text}\n`);
    return;
  }
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: process.env.EMAIL_FROM ?? "Turnly <onboarding@resend.dev>",
      to: [message.to],
      subject: message.subject,
      text: message.text,
    }),
  });
  if (!response.ok) throw new Error(`Resend ${response.status}: ${await response.text()}`);
}
