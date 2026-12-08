import Booking from '@/models/Booking';
import Client from '@/models/Client';
import Payment from '@/models/Payment';
import { DEFAULT_CURRENCY } from '@/lib/currency';
import { connectDB } from '@/lib/mongodb';

interface FinalizePaymentInput {
  razorpayOrderId: string;
  razorpayPaymentId: string;
  razorpaySignature?: string;
}

interface RecordPaymentFailureInput {
  razorpayOrderId: string;
  razorpayPaymentId: string;
  method?: string;
  failureCode?: string;
  failureDescription?: string;
  failureSource?: string;
  failureStep?: string;
  failureReason?: string;
  failedAt?: Date;
}

export async function finalizePayment({
  razorpayOrderId,
  razorpayPaymentId,
  razorpaySignature,
}: FinalizePaymentInput) {
  await connectDB();

  const existingBooking = await Booking.findOne({ razorpayOrderId });

  if (!existingBooking) {
    return { booking: null, payment: null, client: null, wasAlreadyPaid: false };
  }

  const wasAlreadyPaid = existingBooking.paymentStatus === 'paid';

  const paymentFields = {
    bookingId: existingBooking._id,
    clientId: existingBooking.clientId,
    amount: existingBooking.totalAmount,
    currency: existingBooking.currency || DEFAULT_CURRENCY,
    conversionRate: existingBooking.conversionRate || 1,
    razorpayOrderId,
    razorpayPaymentId,
    status: 'captured',
    ...(razorpaySignature ? { razorpaySignature } : {}),
  };
  const paymentOptions = {
    new: true,
    runValidators: true,
  };
  let payment = await Payment.findOneAndUpdate(
    { razorpayPaymentId },
    {
      $set: paymentFields,
      $unset: {
        failureCode: 1,
        failureDescription: 1,
        failureSource: 1,
        failureStep: 1,
        failureReason: 1,
        failedAt: 1,
      },
    },
    paymentOptions
  );
  if (!payment) {
    payment = await Payment.findOneAndUpdate(
      { razorpayOrderId, razorpayPaymentId: '', status: 'created' },
      { $set: paymentFields },
      paymentOptions
    );
  }
  if (!payment) {
    payment = await Payment.create(paymentFields);
  }

  const booking = await Booking.findByIdAndUpdate(
    existingBooking._id,
    {
      razorpayPaymentId,
      paymentStatus: 'paid',
      status: 'confirmed',
    },
    { new: true }
  );

  const clientId = payment?.clientId || booking?.clientId;
  const client = clientId ? await Client.findById(clientId) : null;

  return { booking, payment, client, wasAlreadyPaid };
}

export async function recordPaymentFailure({
  razorpayOrderId,
  razorpayPaymentId,
  method,
  failureCode,
  failureDescription,
  failureSource,
  failureStep,
  failureReason,
  failedAt,
}: RecordPaymentFailureInput) {
  await connectDB();

  const booking = await Booking.findOne({ razorpayOrderId });
  if (!booking) {
    return { booking: null, payment: null };
  }

  const failureFields = {
    bookingId: booking._id,
    clientId: booking.clientId,
    amount: booking.totalAmount,
    currency: booking.currency || DEFAULT_CURRENCY,
    conversionRate: booking.conversionRate || 1,
    razorpayOrderId,
    razorpayPaymentId,
    status: 'failed',
    method: method || '',
    failureCode: failureCode || '',
    failureDescription: failureDescription || '',
    failureSource: failureSource || '',
    failureStep: failureStep || '',
    failureReason: failureReason || '',
    failedAt: failedAt || new Date(),
  };

  let payment = await Payment.findOneAndUpdate(
    { razorpayPaymentId },
    { $set: failureFields },
    { new: true, runValidators: true }
  );
  if (!payment) {
    payment = await Payment.findOneAndUpdate(
      { razorpayOrderId, razorpayPaymentId: '', status: 'created' },
      { $set: failureFields },
      { new: true, runValidators: true }
    );
  }
  if (!payment) {
    payment = await Payment.create(failureFields);
  }

  await Booking.findOneAndUpdate(
    { _id: booking._id, paymentStatus: { $in: ['pending', 'failed'] } },
    { $set: { paymentStatus: 'failed' } }
  );

  return { booking, payment };
}