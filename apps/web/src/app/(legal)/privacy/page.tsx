export const metadata = { title: "Privacy Policy — Tourism Planner" };

export default function PrivacyPage() {
  return (
    <>
      <h1>Privacy Policy</h1>
      <p>Last updated: [date]</p>

      <h2>1. What we collect</h2>
      <ul>
        <li>Account data: name, email, password hash (or OAuth identity), avatar.</li>
        <li>Trip data you create: itineraries, budgets, bookings, participant details you add (including emergency contacts, entered at your discretion).</li>
        <li>Usage data: login timestamps, IP address and user agent on refresh-token issuance (for session security).</li>
      </ul>

      <h2>2. How we use it</h2>
      <p>
        To operate the service you&apos;re using it for: rendering your trips, computing budgets, generating
        documents, and — where you opt in — calling Google Maps or an AI provider to enrich itinerary suggestions.
        We don&apos;t sell trip or participant data.
      </p>

      <h2>3. Third parties we share data with</h2>
      <ul>
        <li>
          <strong>Google Maps Platform</strong> — destination/location text is sent when you use route planning,
          nearby-attraction search, or the AI planner&apos;s place grounding.
        </li>
        <li>
          <strong>AI provider (Anthropic)</strong> — destination, budget, interests, and grounded place candidates
          are sent when you use the AI Trip Planner.
        </li>
        <li>
          <strong>Cloud infrastructure</strong> — your data is stored on AWS Lightsail-hosted infrastructure we
          operate; see the Terms for how account access works.
        </li>
      </ul>

      <h2>4. Participant data added by organizers</h2>
      <p>
        Trip organizers may add participants — including guests without accounts — with contact and emergency
        information. This data is visible to the trip&apos;s organizer and collaborators only, and exists to
        support running the actual trip (rosters, room/vehicle assignments, emergency contacts).
      </p>

      <h2>5. Data retention and deletion</h2>
      <p>
        Trip data is retained until you delete the trip or your account. Refresh token records are retained for
        session security and expire automatically. Contact us to request full account deletion.
      </p>

      <h2>6. Your rights</h2>
      <p>
        You can access, export (via the Documents feature), or delete your trip data at any time from within the
        product. For account-level requests, contact [contact email].
      </p>

      <h2>7. Contact</h2>
      <p>Questions about this policy: [contact email].</p>
    </>
  );
}
