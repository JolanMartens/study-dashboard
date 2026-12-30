import type { Metadata } from "next";
import Link from "next/link";
import { StackedLogo } from "@/components/Logo";

export const metadata: Metadata = {
  title: "Privacy policy · studydough",
};

// Fill these in through environment variables (see .env.example), so nothing personal lives in the code.
const OWNER = process.env.NEXT_PUBLIC_PRIVACY_OWNER || "the person who runs studydough";
const CONTACT = process.env.NEXT_PUBLIC_PRIVACY_CONTACT || "";
const UPDATED = "30 December 2026";

function H({ children }: { children: React.ReactNode }) {
  return <h2 className="mb-2 mt-8 text-lg font-semibold">{children}</h2>;
}

export default function PrivacyPolicyPage() {
  const contact = CONTACT ? (
    <a className="text-accent underline" href={`mailto:${CONTACT}`}>
      {CONTACT}
    </a>
  ) : (
    "the contact details given to you by the person who invited you"
  );

  return (
    <div className="min-h-screen bg-bg">
      <div className="mx-auto max-w-2xl px-5 py-10 leading-relaxed [&_li]:mb-1 [&_p]:mb-3 [&_ul]:mb-3 [&_ul]:list-disc [&_ul]:pl-5">
        <Link href="/" className="mb-8 inline-flex" aria-label="studydough home">
          <StackedLogo width={150} />
        </Link>
        <h1 className="page-title mb-1 text-3xl font-bold">Privacy policy</h1>
        <p className="text-sm text-muted">Last updated: {UPDATED}</p>

        <p>
          studydough is a small, non-commercial study planner used by a group of friends. This page explains what
          personal data it stores, why, who helps process it, and what your rights are under the General Data Protection
          Regulation (GDPR). In short: your data is only used to run the app for you. There are no ads, no analytics and
          no selling of data.
        </p>

        <H>1. Who is responsible</H>
        <p>
          The data controller is {OWNER}. For any privacy question or request, contact {contact}.
        </p>

        <H>2. What we store</H>
        <ul>
          <li>
            <strong>Account:</strong> your name, email address, a unique user ID and, if you sign in with Google, the
            link to your Google profile photo. Passwords are handled by Google Firebase and never seen by us.
          </li>
          <li>
            <strong>What you put in the app:</strong> tasks, courses, chapters and their progress, course notes, exams
            and your study plan, widgets and their settings (for example checklists, quick notes, links, habits, books,
            countdown dates), pictures you upload, and focus timer sessions (date, length and course).
          </li>
          <li>
            <strong>Settings:</strong> theme, font, layout and similar choices.
          </li>
          <li>
            <strong>Friends tab (on unless you turn it off):</strong> a summary that friends with your friend code can
            see: your name, photo, study time this week and today, streak, chapter counts per course, and whether your
            focus timer is running. Your upcoming exams (course, date, time and place) are shown too, unless you turn
            that off under Share on the Exams page. If you quick-invite friends to a study room, the room code and name
            are added too. While you are in a public study room, its code is part of it, so your friends can join. Your
            tasks, notes and plan are never shared.
          </li>
          <li>
            <strong>Shared courses and exam dates (only if you click Share):</strong> the course name, icon, color,
            chapter titles and lesson titles and dates, or your exam days, stored under a code so a friend can import
            them.
          </li>
          <li>
            <strong>Timetable:</strong> classes you type in, and calendar links you add (for example from TimeEdit). To
            load such a link, our server fetches the calendar for you and passes it straight to your browser; it is not
            stored or logged on the server. A copy is cached in your own browser so the timetable also works offline.
          </li>
          <li>
            <strong>Study rooms (only if you start or join one):</strong> the room name, the shared timer, and the name,
            photo and last-seen time of each person in it, readable by anyone with the room code. You are removed when
            you leave; the room is deleted when its creator leaves last or deletes their account.
          </li>
          <li>
            <strong>Phone notifications (only if you turn them on):</strong> for each device, the push address your
            browser gives us and a short device name (like &quot;Android&quot;), your time zone and the times you
            picked. To write the notifications, a scheduled job reads your tasks, exams and plan for that day and
            remembers which reminders it already sent. Turn them off or remove a device in Settings › Notifications.
          </li>
          <li>
            <strong>Kairos test (only if you sign up for it):</strong> the email address you fill in and when you did.
            The person who runs studydough adds it to the list of testers on Google Play, so you can install the app,
            and sends you the link. Take yourself off the list in the same place, or by deleting your account; ask us to
            remove you from the list on Google Play too.
          </li>
          <li>
            <strong>Database usage counts:</strong> how many times each part of the app reads from or writes to the
            database, added up per day for everyone together. Only totals are stored, nothing about who they came from.
          </li>
          <li>
            <strong>Phone widget (only if you make a widget link):</strong> your study minutes per day and per course
            for the last two weeks, those course names and your streak, readable by anyone who has your private link.
            Turning the link off in Settings › Phone widget deletes this copy.
          </li>
          <li>
            <strong>Technical data:</strong> our hosting and sign-in providers process your IP address and basic request
            details to deliver the site and keep it secure.
          </li>
        </ul>

        <H>3. Why, and on what legal basis</H>
        <ul>
          <li>
            To give you the app you signed up for: your account, saving and syncing your study data (GDPR article
            6(1)(b), performance of a contract).
          </li>
          <li>
            Your Friends summary, which is on by default so friends who have your friend code can follow your progress
            (article 6(1)(f), legitimate interest: studying together with friends is what the app is for). Only people
            you give your code to can see it, and you can turn it off any time on the Friends tab (&quot;Share my
            progress with friends&quot;); it disappears straight away.
          </li>
          <li>
            Study rooms, a phone widget link, signing up for the Kairos test and sharing courses or exam dates, which
            only happen when you choose to (article 6(1)(a), consent). You can withdraw this at any time.
          </li>
          <li>Keeping the service secure and working (article 6(1)(f), legitimate interest).</li>
        </ul>

        <H>4. Who helps us (processors)</H>
        <ul>
          <li>
            <strong>Google Firebase</strong> (Google Ireland Ltd. / Google LLC): sign-in (Firebase Authentication) and
            the database (Cloud Firestore), with data stored in Europe where the project is set up that way.{" "}
            <a
              className="text-accent underline"
              href="https://firebase.google.com/support/privacy"
              target="_blank"
              rel="noopener noreferrer"
            >
              Firebase privacy
            </a>
          </li>
          <li>
            <strong>Vercel Inc.</strong>: hosts the website.{" "}
            <a
              className="text-accent underline"
              href="https://vercel.com/legal/privacy-policy"
              target="_blank"
              rel="noopener noreferrer"
            >
              Vercel privacy policy
            </a>
          </li>
          <li>
            <strong>Spotify account (only if you log in with Spotify in a Spotify widget):</strong> your browser talks
            to Spotify directly to show and control what you&apos;re playing. The login is kept only in that browser; we
            never see or store it, or what you listen to. Log out with the button in the widget, or remove studydough
            under Apps in your Spotify account settings. Spotify&apos;s own privacy policy applies.
          </li>
          <li>
            <strong>GitHub Actions</strong> and your browser&apos;s push service (Google for Chrome and Android, Apple
            for iPhone, Mozilla for Firefox): only if you turn on phone notifications. The scheduled job that sends them
            runs on GitHub; the text of each notification passes, encrypted, through the push service of your browser.
          </li>
          <li>
            <strong>Open-Meteo</strong>: only if you add the weather widget. Your browser sends the place you typed (and
            its coordinates) to Open-Meteo to get the forecast. No account or key is involved.
          </li>
          <li>
            <strong>Embedded content</strong> (for example YouTube, Spotify or Google Calendar): only if you add an
            embed widget yourself. That provider then loads in your browser and its own privacy policy applies. YouTube
            videos use the privacy-enhanced youtube-nocookie.com address. For the small music player, our server asks
            Spotify for the name and cover of the song that&apos;s playing (only the song&apos;s id is sent; nothing is
            stored).
          </li>
          <li>
            <strong>Lofi radio</strong>: only if you add the lofi radio widget. Your browser asks the open Radio Browser
            directory (radio-browser.info) for a list of lofi stations, and when you press play it streams straight from
            that station&apos;s server, which sees your IP address like any website does. Nothing about you is sent to
            them by studydough.
          </li>
        </ul>
        <p>
          Some of these companies may process data outside the European Economic Area, for example in the United States.
          They do so under the EU–US Data Privacy Framework and/or the European Commission&apos;s Standard Contractual
          Clauses.
        </p>

        <H>5. How long we keep it</H>
        <p>
          Your data is kept as long as you have an account. You can delete single items at any time, and you can delete
          your whole account in Settings → Privacy &amp; your data. That removes your study data, your Friends summary,
          courses you shared, your place in a study room and your login straight away. Copies in our providers&apos;
          backups disappear as those backups expire.
        </p>

        <H>6. Your rights</H>
        <p>You have the right to:</p>
        <ul>
          <li>
            see the data we have about you, and get a copy (Settings → Download my data gives you everything as a file);
          </li>
          <li>have it corrected (you can edit everything in the app);</li>
          <li>have it deleted (Settings → Delete my account);</li>
          <li>
            restrict or object to processing, and withdraw consent or object (for example by turning off sharing);
          </li>
          <li>take your data to another service (data portability, the download above is a standard JSON file);</li>
          <li>
            complain to a data protection authority. In Belgium this is the{" "}
            <a
              className="text-accent underline"
              href="https://www.dataprotectionauthority.be"
              target="_blank"
              rel="noopener noreferrer"
            >
              Data Protection Authority (GBA/APD)
            </a>
            ; elsewhere, the authority in your country.
          </li>
        </ul>
        <p>For anything you can&apos;t do in the app yourself, contact {contact}. We answer within one month.</p>

        <H>7. Cookies and local storage</H>
        <p>
          studydough uses no advertising, analytics or tracking cookies, so there is no cookie banner. It only stores
          what is strictly needed for the app to work, in your browser&apos;s local storage: your sign-in session (kept
          by Firebase), an offline copy of your data so the app loads fast, and preferences such as your theme and focus
          timer state. Embedded content you add yourself may set its own cookies.
        </p>

        <H>8. Security</H>
        <p>
          All traffic is encrypted (HTTPS). Database rules make sure each account can only read and write its own data;
          the only exceptions are the Friends summary and shared courses you choose to publish, which can only be read
          by signed-in people who know the code.
        </p>

        <H>9. Children</H>
        <p>studydough is meant for students and isn&apos;t intended for children under 13.</p>

        <H>10. Changes</H>
        <p>
          If this policy changes in a way that matters, the app will show a notice the next time you open it. The date
          at the top always shows the latest version.
        </p>

        <p className="mt-10 text-sm">
          <Link href="/" className="text-accent underline">
            ← Back to the app
          </Link>
        </p>
      </div>
    </div>
  );
}
