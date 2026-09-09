import { sendEmail } from '@/lib/email';

export async function GET() {
  try {
    const testRecipient = process.env.CONTACT_ENQUIRY_EMAIL || process.env.ADMIN_EMAIL || 'sunny@skybirds.net';

    await sendEmail({
      to: testRecipient,
      subject: 'Test Email from Sky Birds',
      html: '<h2>This is a test email from your Next.js app.</h2><p>If you received this, your mail setup is working correctly!</p><p><strong>Sender:</strong> ' + (process.env.MICROSOFT_MAIL_FROM || process.env.SMTP_USER || 'sunny@skybirds.net') + '</p>'
    });
    return new Response('Test email sent successfully!', { status: 200 });
  } catch (error) {
    return new Response('Failed to send test email: ' + error, { status: 500 });
  }
}
