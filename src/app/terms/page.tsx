import type { Metadata } from "next";
import Link from "next/link";
import { StackedLogo } from "@/components/Logo";
import { CONTACT, OWNER } from "@/lib/site";

export const metadata: Metadata = {
  title: "Terms of use",
  description: "The rules for using studydough, the free study planner.",
};

const UPDATED = "19 December 2026";

function H({ children }: { children: React.ReactNode }) {
  return <h2 className="mb-2 mt-8 text-lg font-semibold">{children}</h2>;
}

// Plain-language terms. A template that matches how the app works; it isn't legal advice.
export default function TermsPage() {
  const who = OWNER || "the person who runs studydough";
  const contact = CONTACT ? (
    <a className="text-accent underline" href={`mailto:${CONTACT}`}>
      {CONTACT}
    </a>
  ) : (
    "the contact address on the privacy policy"
  );
  return (
    <div className="min-h-screen bg-bg">
      <div className="mx-auto max-w-2xl px-5 py-10 leading-relaxed [&_li]:mb-1 [&_p]:mb-3 [&_ul]:mb-3 [&_ul]:list-disc [&_ul]:pl-5">
        <Link href="/home" className="mb-8 inline-flex" aria-label="studydough home">
          <StackedLogo width={150} />
        </Link>
        <h1 className="page-title mb-1 text-3xl font-bold">Terms of use</h1>
        <p className="text-sm text-muted">Last updated: {UPDATED}</p>

        <p>
          These terms are the rules for using studydough, a free study planner run by {who}, a student in Belgium. By
          making an account you agree to them. They&apos;re written to be read, so they&apos;re short.
        </p>

        <H>1. Who can use it</H>
        <ul>
          <li>You must be at least 13 years old. In Belgium, 13 is the age from which you can agree to this yourself.</li>
          <li>One person per account. Keep your password to yourself; you&apos;re responsible for what happens in your account.</li>
        </ul>

        <H>2. What studydough is</H>
        <p>
          A website to plan your courses, exams and study time, alone or with friends. It&apos;s free. Optional extras,
          like themes, may cost a small amount in the future; if so, their price is shown before you buy, and everything
          you need to study stays free.
        </p>

        <H>3. Your content</H>
        <ul>
          <li>
            What you put in studydough (tasks, courses, notes, pictures) stays yours. You let studydough store and show it
            to you, and to the friends you choose to share with, only to run the app.
          </li>
          <li>You can download all of it or delete your account at any time in Settings › Privacy &amp; your data.</li>
          <li>
            How your data is handled, and where it is stored (in the European Union), is explained in the{" "}
            <Link href="/privacypolicy" className="text-accent underline">
              privacy policy
            </Link>
            .
          </li>
        </ul>

        <H>4. Fair use</H>
        <p>Don&apos;t:</p>
        <ul>
          <li>upload anything illegal, hateful, sexual, or that you don&apos;t have the right to share;</li>
          <li>harass or spam other people, for example through friend requests, study rooms or shared courses;</li>
          <li>
            use scripts, bots or other automated ways to use studydough, try to get around its limits or security, or
            put a heavy load on it;
          </li>
          <li>try to access other people&apos;s accounts or data;</li>
          <li>use studydough to advertise or sell things without permission.</li>
        </ul>
        <p>
          If an account breaks these rules, it can be limited, blocked or deleted, where possible after a warning. If you
          think that happened by mistake, contact {contact}.
        </p>

        <H>5. No guarantees</H>
        <p>
          studydough is a hobby project, made and run by one student in their free time. It is provided as it is: it
          might sometimes be down, have bugs, or change. Keep your own copy of anything important (Settings › Download my
          data). The exam planner gives suggestions; you decide how you study. As far as the law allows, studydough is
          not liable for indirect damage, such as lost study time or a missed deadline. Nothing in these terms limits
          your rights as a consumer under Belgian or EU law.
        </p>

        <H>6. Changes and ending</H>
        <ul>
          <li>
            If these terms change in a way that matters, the app shows a notice. If you don&apos;t agree, you can delete
            your account.
          </li>
          <li>
            If studydough ever stops, you&apos;ll be told at least 30 days ahead, so you can download your data.
          </li>
        </ul>

        <H>7. Law</H>
        <p>Belgian law applies. Questions or complaints: {contact}. We&apos;ll always try to sort it out together first.</p>

        <p className="mt-10 text-sm">
          <Link href="/" className="text-accent underline">
            ← Back to the app
          </Link>
        </p>
      </div>
    </div>
  );
}
