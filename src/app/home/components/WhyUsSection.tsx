'use client';

import React, { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import Icon from '@/components/ui/AppIcon';

interface Testimonial {
  _id: string;
  name: string;
  quote: string;
  imageUrl: string;
  rating: number;
}

const differentiators = [
{
  icon: 'CurrencyRupeeIcon',
  title: 'Transparent Pricing',
  desc: 'Every quote is itemized. No hidden fees, no surprises at checkout. What you see is exactly what you pay.'
},
{
  icon: 'AdjustmentsHorizontalIcon',
  title: 'Fully Customized Itineraries',
  desc: "No one-size-fits-all packages. Your team's schedule, preferences, and budget â€” we build around you."
},
{
  icon: 'BriefcaseIcon', title: 'Corporate Account Management', desc: 'Dedicated relationship manager, consolidated invoicing, GST-compliant billing, and travel policy compliance.'
},
{
  icon: 'ShieldCheckIcon', title: 'Risk-Free Travel Planning', desc: "Flexible cancellation, rebooking support, and travel insurance options â€” so disruptions don't derail your business."
}];


export default function WhyUsSection() {
  const sectionRef = useRef<HTMLElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const [current, setCurrent] = useState(0);
  const timeoutRef = useRef<NodeJS.Timeout | null>(null);
  const [testimonials, setTestimonials] = useState<Testimonial[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch('/api/testimonials')
      .then((res) => res.json())
      .then((data) => {
        if (Array.isArray(data)) setTestimonials(data);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  // Auto-advance testimonial every 5 seconds
  useEffect(() => {
    if (!testimonials.length) return;
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    timeoutRef.current = setTimeout(() => {
      setCurrent((prev) => (prev + 1) % testimonials.length);
    }, 5000);
    return () => {
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
    };
  }, [current, testimonials.length]);

  const currentTestimonial = testimonials[current];
  const currentTestimonialImage =
    typeof currentTestimonial?.imageUrl === 'string' && currentTestimonial.imageUrl.trim()
      ? currentTestimonial.imageUrl.trim()
      : '/assets/images/no_image.png';

  return (
    <section
      id="why-us"
      ref={sectionRef}
      className="max-w-7xl xl:max-w-[96rem] mx-auto w-full rounded-5xl bg-white px-6 py-16 shadow-card md:px-16 md:py-20">
      <div className="grid items-center gap-14 md:gap-20 lg:grid-cols-2">

        {/* Left â€” Testimonial Carousel in Circle with spinning border */}
        <div className="relative flex min-h-[360px] w-full flex-col items-center justify-center pb-16 opacity-100 sm:min-h-[520px] sm:pb-20">
          <div className="relative flex aspect-square w-full max-w-[320px] items-center justify-center sm:max-w-[420px]">
            {/* Spinning dashed ring wraps only the testimonial circle */}
            <div
              className="absolute animate-spin-slow rounded-full border-2 border-dashed pointer-events-none"
              style={{
                width: 'calc(100% + 32px)',
                height: 'calc(100% + 32px)',
                borderColor: 'rgba(232,160,32,0.35)',
                left: '-16px',
                top: '-16px',
              }}
            />
            {/* Circular testimonial */}
            <div className="aspect-square rounded-full overflow-hidden border-8 border-white shadow-card-lg relative z-10 flex items-center justify-center bg-[#F8F8F8] w-full h-full">
              {loading ? (
                <div className="flex items-center justify-center h-full w-full">
                  <div className="w-10 h-10 border-4 border-navy/20 border-t-navy rounded-full animate-spin" />
                </div>
              ) : testimonials.length === 0 ? (
                <p className="font-serif italic text-lg text-navy/50 p-8 text-center">No testimonials yet.</p>
              ) : (
                <AnimatePresence mode="wait">
                  <motion.div
                    key={current}
                    initial={{ opacity: 0, y: 30 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -30 }}
                    transition={{ duration: 0.5 }}
                    className="flex h-full w-full flex-col items-center justify-center p-6 text-center sm:p-8"
                  >
                    <p className="mb-4 font-serif text-base italic text-navy sm:text-lg md:text-2xl">"{currentTestimonial.quote}"</p>
                    <span className="font-bold text-navy text-base md:text-lg">{currentTestimonial.name}</span>
                  </motion.div>
                </AnimatePresence>
              )}
            </div>
            {/* Client image - further down right, above ring */}
            {!loading && testimonials.length > 0 && (
              <div className="absolute bottom-0 right-2 z-20 translate-y-1/2 sm:-bottom-14 sm:-right-14 sm:translate-y-0">
                <div className="flex flex-col items-center">
                  <span className="block rounded-full bg-white p-[6px] shadow sm:p-[8px]">
                    <img src={currentTestimonialImage} alt={currentTestimonial.name} className="h-24 w-24 rounded-full object-cover shadow-xl sm:h-36 sm:w-36" />
                  </span>
                  <div className="flex gap-0.5 mt-2 justify-center">
                    {[1,2,3,4,5].map((s) => (
                      <span key={s} className="text-base sm:text-xl" style={{ color: s <= Math.round(currentTestimonial.rating) ? '#E8A020' : '#D1D5DB' }}>&#9733;</span>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Right â€” Differentiators */}
        <div className="space-y-8 bg-white rounded-3xl p-8 md:p-10">
          <div className="space-y-4">
            <span
              className="inline-block px-3 py-1 rounded-md text-[10px] font-bold uppercase tracking-widest text-navy bg-white border border-navy/10 shadow-sm"
            >
              Why Sky Birds
            </span>
            <h2 className="text-4xl md:text-5xl font-bold tracking-tight text-navy leading-tight">
              Crafting Journeys <br />
              <span className="font-serif italic font-light" style={{ color: '#E8A020' }}>Not Just Booking Trips.</span>
            </h2>
            <p className="text-navy/70 text-base leading-relaxed font-medium">
              We act as your in-house travel desk â€” proactive, accountable, and always aligned with your business goals.
            </p>
          </div>

          <div ref={listRef} className="space-y-5">
            {differentiators.map((item) =>
              <div
                key={item.title}
                className="diff-item flex gap-5 items-start p-5 rounded-2xl hover:shadow-xl transition-all duration-200 opacity-100 bg-white border border-navy/10">
                <div
                  className="w-12 h-12 rounded-xl flex items-center justify-center shrink-0 bg-gradient-to-br from-[#E8A020]/10 to-[#2A7FD4]/10 shadow-sm">
                  <Icon name={item.icon as Parameters<typeof Icon>[0]['name']} size={24} variant="outline" style={{ color: '#2A7FD4' }} />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-navy mb-1">{item.title}</h3>
                  <p className="text-sm text-navy/60 leading-relaxed">{item.desc}</p>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );

}
