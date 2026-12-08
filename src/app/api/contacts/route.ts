import { NextRequest, NextResponse } from 'next/server';
import { connectDB } from '@/lib/mongodb';
import Contact from '@/models/Contact';
import { auth } from '@/lib/auth';
import { sendEmail, contactNotificationTemplate, contactConfirmationTemplate } from '@/lib/email';

function getEmailErrorDetails(error: unknown) {
  if (!error || typeof error !== 'object') {
    return { message: String(error) };
  }

  const err = error as {
    message?: string;
    code?: string;
    responseCode?: number;
    command?: string;
    response?: string;
  };

  return {
    message: err.message,
    code: err.code,
    responseCode: err.responseCode,
    command: err.command,
    response: err.response,
  };
}

export async function GET() {
  try {
    const session = await auth();
    if (!session?.user?.role || !['admin', 'superadmin'].includes(session.user.role)) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    await connectDB();
    const contacts = await Contact.find().sort({ createdAt: -1 });
    return NextResponse.json(contacts);
  } catch (error) {
    console.error('Contacts fetch error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const data = await req.json();
    const { fullName, email } = data;

    if (!fullName || !email) {
      return NextResponse.json({ error: 'Name and email are required' }, { status: 400 });
    }

    await connectDB();
    const contact = await Contact.create(data);

    // Send notification email to the enquiry mailbox with optional CC.
    const enquiryEmail = process.env.CONTACT_ENQUIRY_EMAIL || process.env.ADMIN_EMAIL || 'sunny@skybirds.net';
   // const ccEmail = process.env.CONTACT_CC_EMAIL || process.env.ADMIN_CC_EMAIL;
    if (enquiryEmail) {
      try {
        await sendEmail({
          to: enquiryEmail,
        //  cc: ccEmail,
          replyTo: email,
          subject: `New Contact: ${fullName} — Sky Birds`,
          html: contactNotificationTemplate(data),
        });
      } catch (emailError) {
        console.error('Admin notification email failed:', getEmailErrorDetails(emailError));
      }
    }

    // Send confirmation email to the enquirer
    // if (email) {
    //   try {
    //     await sendEmail({
    //       to: email,
    //       subject: 'We received your enquiry — Sky Birds',
    //       html: contactConfirmationTemplate(data),
    //     });
    //   } catch (emailError) {
    //     console.error('Confirmation email failed:', getEmailErrorDetails(emailError));
    //   }
    // }

    return NextResponse.json({ message: 'Thank you! We will get back to you soon.', id: contact._id }, { status: 201 });
  } catch (error) {
    console.error('Contact create error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
