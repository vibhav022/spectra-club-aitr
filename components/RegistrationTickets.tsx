"use client";

import Image from "next/image";
import { ArrowUpRight, CalendarDays, MapPin } from "lucide-react";
import { mediaSrc } from "@/lib/api";
import { useLive } from "@/lib/live";
import { dateLabel, timeLabel } from "@/lib/useUpcomingEvents";
import { SectionHead } from "./SectionHead";

interface Ticket {
  id: string;
  title: string;
  date: string;
  time: string;
  venue: string | null;
  description: string | null;
  registrationUrl: string;
  pricePaise: number;
  poster: string;
}

const rupees = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", minimumFractionDigits: 0, maximumFractionDigits: 2 });

export function RegistrationTickets() {
  const live = useLive<{ items: Ticket[] }>("/api/public/registration-tickets");
  if (live.status !== "ok" || !live.data.items.length) return null;

  return (
    <section aria-labelledby="registration-title" className="py-12 sm:py-16">
      <div className="container-x">
        <SectionHead id="registration-title" eyebrow="Event registration" title="What’s happening" />
        <ul className="mt-7 grid gap-3 md:mt-9">
          {live.data.items.map((ticket) => {
            const startsAt = `${ticket.date}T${ticket.time}:00+05:30`;
            const price = ticket.pricePaise === 0 ? "Free" : rupees.format(ticket.pricePaise / 100);
            return (
              <li key={ticket.id} className="relative grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] items-center gap-3 overflow-hidden rounded-[var(--radius-card)] border border-accent/25 bg-gradient-to-br from-accent/8 to-bg-deep p-3.5 before:pointer-events-none before:absolute before:-left-2 before:top-1/2 before:size-4 before:-translate-y-1/2 before:rounded-full before:border before:border-accent/25 before:bg-bg-deep after:pointer-events-none after:absolute after:-right-2 after:top-1/2 after:size-4 after:-translate-y-1/2 after:rounded-full after:border after:border-accent/25 after:bg-bg-deep sm:gap-4 sm:p-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)_auto] md:gap-x-6 md:gap-y-4">
                <div className="relative aspect-video overflow-hidden rounded-xl border border-white/10 bg-bg-deep">
                  <Image
                    src={mediaSrc(ticket.poster)!}
                    alt={`Poster for ${ticket.title}`}
                    fill
                    sizes="(min-width: 768px) 29vw, 40vw"
                    className="object-contain"
                  />
                </div>
                <div className="contents md:block">
                  <div className="min-w-0">
                    <h3 className="[overflow-wrap:anywhere] text-lg font-semibold leading-tight text-ink md:text-2xl">{ticket.title}</h3>
                    <p className="mt-2 flex items-start gap-1.5 text-xs text-ink-soft md:text-sm">
                      <CalendarDays aria-hidden="true" className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent" />
                      <time dateTime={startsAt}>{dateLabel(startsAt)} · {timeLabel(startsAt)} IST</time>
                    </p>
                    {ticket.venue && (
                      <p className="mt-1.5 flex items-start gap-1.5 text-xs text-ink-soft md:text-sm">
                        <MapPin aria-hidden="true" className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent" />
                        <span className="min-w-0 [overflow-wrap:anywhere]">{ticket.venue}</span>
                      </p>
                    )}
                    <p className="mt-2 font-semibold tabular-nums text-ink md:hidden">{price}</p>
                  </div>
                  {ticket.description && <p className="col-span-2 [overflow-wrap:anywhere] text-sm leading-relaxed text-ink-soft md:mt-2">{ticket.description}</p>}
                </div>
                <div className="col-span-2 flex items-center justify-between gap-4 md:col-span-1 md:self-stretch md:border-l md:border-dashed md:border-accent/35 md:pl-5">
                  <p className="hidden text-lg font-semibold tabular-nums text-ink md:block">{price}</p>
                  <a
                    href={ticket.registrationUrl}
                    aria-label={`Register for ${ticket.title}`}
                    className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-accent/60 px-4 text-sm font-semibold text-ink transition-colors hover:bg-accent/15 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent md:w-auto"
                  >
                    Register <ArrowUpRight aria-hidden="true" className="h-4 w-4 text-accent" />
                  </a>
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
