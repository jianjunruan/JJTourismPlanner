export const metadata = { title: "Terms of Service — Tourism Planner" };

export default function TermsPage() {
  return (
    <>
      <h1>Terms of Service</h1>
      <p>Last updated: [date]</p>

      <h2>1. Acceptance of terms</h2>
      <p>
        By creating an account or using Tourism Planner, you agree to these Terms of Service. If you are using the
        service on behalf of an agency, you confirm you have authority to bind that agency to these terms.
      </p>

      <h2>2. What the service does</h2>
      <p>
        Tourism Planner lets trip organizers build and share multi-day group itineraries, track budgets, manage
        participants, and generate related documents. It does not process payments or bookings on your behalf
        unless explicitly stated for a given feature.
      </p>

      <h2>3. Accounts and access</h2>
      <p>
        You are responsible for the accuracy of information you enter, for keeping your credentials secure, and for
        activity that happens under your account. Trip data you create belongs to you and the collaborators you
        explicitly grant access to.
      </p>

      <h2>4. Third-party services</h2>
      <p>
        Certain features call third-party providers on your behalf, including Google Maps (location and routing
        data) and an AI provider (itinerary suggestions). Using those features means the relevant request data
        (e.g. destination, interests) is sent to that provider. See the Privacy Policy for details.
      </p>

      <h2>5. Acceptable use</h2>
      <ul>
        <li>Don&apos;t use the service to store or share content you don&apos;t have rights to.</li>
        <li>Don&apos;t attempt to access another agency&apos;s or organizer&apos;s trip data without authorization.</li>
        <li>Don&apos;t abuse rate limits, scrape the API, or attempt to disrupt the service.</li>
      </ul>

      <h2>6. Termination</h2>
      <p>
        You may stop using the service and delete your account at any time. We may suspend accounts that violate
        these terms or pose a security risk to the platform or other users.
      </p>

      <h2>7. Disclaimer</h2>
      <p>
        The service is provided &quot;as is.&quot; AI-generated suggestions and computed routes are estimates —
        verify costs, availability, and logistics independently before relying on them for a real trip.
      </p>

      <h2>8. Contact</h2>
      <p>Questions about these terms: [contact email].</p>
    </>
  );
}
