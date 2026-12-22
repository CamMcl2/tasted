// The privacy policy, at /privacy. It describes what the code and migrations/ really do, so when
// those change what is stored, who sees it or how long it's kept, change this and UPDATED too.
import { BackIco, Overlay, extLink } from '../ui.jsx';

const UPDATED = '22 December 2026';
// Who runs Tasted and how to reach them. UK law needs both here before the app opens to the public.
const CONTACT = { name: '', email: '' };
const BOT_CHECK = Boolean(import.meta.env.VITE_TURNSTILE_SITE_KEY);

const Out = ({ href, children }) => <a href={href} {...extLink}>{children}</a>;

function Contact() {
  if (!CONTACT.name || !CONTACT.email) return <p>Tasted is being tested by a small group. If you have a question or a request about your information, ask the person who invited you. We’ll add full contact details here before Tasted opens to everyone.</p>;
  return <p>Tasted is run by {CONTACT.name}, who is responsible for your information. For any question or request, email <a href={`mailto:${CONTACT.email}`}>{CONTACT.email}</a>.</p>;
}

export default function PrivacyScreen({ onClose, z }) {
  return (
    <Overlay z={z} label="Privacy policy" onClose={onClose}
      style={{ background: 'var(--bg)', justifyContent: 'flex-start', overflowY: 'auto', padding: 0, gap: 0 }}>
      <div className="screen-head" style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 12 }}>
        <button onClick={onClose} aria-label="Back" style={{ color: 'var(--text)', display: 'flex', padding: 4 }}><BackIco/></button>
        <div>
          <h1 style={{ fontSize: 20, fontWeight: 800 }}>Privacy policy</h1>
          <div className="muted" style={{ fontSize: 13 }}>Last updated {UPDATED}</div>
        </div>
      </div>

      <article className="policy">
        <div className="card">
          <h2>The short version</h2>
          <ul>
            <li>You can browse, search and scan without an account.</li>
            <li>Your reviews are public. Your email address, shopping list and scans are not.</li>
            <li>There are no adverts or tracking cookies, and we don’t sell your information.</li>
            <li>You can delete your account in the app at any time.</li>
          </ul>
        </div>

        <h2>Who we are</h2>
        <Contact/>

        <h2>What we keep, and why</h2>
        <h3>Your account</h3>
        <p>Your email address, the name you choose and the date you joined. If you use a password, we only keep a scrambled version that can’t be read back. If you sign in with Google, Google sends us your name, email address and profile picture link. If you turn on two-step sign-in, we keep the key that checks your codes. While you’re signed in, we also keep your internet (IP) address and browser type with your sign-in, to help keep accounts safe.</p>
        <h3>Reviews and photos</h3>
        <p>Your ratings, words, tags and photo, plus the shop and price if you add them. Photos are shrunk on your phone first, which removes hidden details such as where they were taken.</p>
        <p>If you post anonymously, other people don’t see your name. We still keep a private record that the review is yours, so you can edit it and so we can stop abuse.</p>
        <h3>Lists, follows, votes and reports</h3>
        <p>Your shopping list, the people you follow, the reviews you mark as helpful, products you add, and anything you report to us.</p>
        <h3>Barcodes you scan</h3>
        <p>If you’re signed in, we save each barcode and when you scanned it, to learn which products people look for and which are missing. If you’re not signed in, we don’t save a record of your scans.</p>
        <h3>Crash reports</h3>
        <p>If the app breaks, it sends us the error, the screen you were on, and your browser and phone type. We don’t attach your name, email address or account.</p>

        <h2>What stays on your phone</h2>
        <ul>
          <li><b>Camera and receipts.</b> Barcodes and receipts are read on your phone. We never receive the camera picture or the receipt photo. The item names read from a receipt are sent to our search to find matches.</li>
          <li><b>Saved for next time.</b> Your browser stores your sign-in, recent searches and a copy of your shopping list, so the list opens without signal. The copy can stay after you sign out. Clearing this site’s data in your browser removes it all.</li>
        </ul>

        <h2>What other people can see</h2>
        <p>Anyone can see your name, the month you joined, your named reviews and photos, and who you follow. Your email address, shopping list, scans, votes and reports aren’t shown to other users. Please don’t put personal details in a review or photo.</p>

        <h2>Our legal reasons</h2>
        <ul>
          <li><b>To provide the service you asked for</b> (contract): your account, reviews, photos, lists, follows and votes.</li>
          <li><b>To run Tasted safely and make it better</b> (legitimate interests): sign-in security, scan history, reports, crash reports and backups.</li>
        </ul>
        <p>You don’t have to give us any of this, but you need an email address or a Google account to sign up. We don’t use your information to make automatic decisions about you.</p>

        <h2>Who helps us run Tasted</h2>
        <ul>
          <li><b>Supabase</b> stores accounts, reviews, photos and lists, in Ireland. It sees your IP address when the app loads or saves something. <Out href="https://supabase.com/privacy">Their policy</Out></li>
          <li><b>Vercel</b> delivers the app to your browser, so it sees your IP address. <Out href="https://vercel.com/legal/privacy">Their policy</Out></li>
          <li><b>Open Food Facts</b> supplies product details. Its photos load straight from its servers, so it sees your IP address. When we look up a barcode we don’t know, we send only the barcode. <Out href="https://world.openfoodfacts.org/privacy">Their policy</Out></li>
          <li><b>Google</b> is involved only if you choose to sign in with Google. <Out href="https://policies.google.com/privacy">Their policy</Out></li>
          {BOT_CHECK && <li><b>Cloudflare</b> checks that you’re not a bot when you sign in, using your IP address and browser details. <Out href="https://www.cloudflare.com/privacypolicy/">Their policy</Out></li>}
        </ul>
        <p>Some of these companies also handle information outside the UK, including in the United States. UK law treats countries in the European Economic Area, such as Ireland, as giving suitable protection. For other countries, Supabase and Vercel commit to approved contract terms or data protection schemes, which their policies explain. We may also share information if the law requires it.</p>

        <h2>How long we keep it</h2>
        <ul>
          <li><b>Your account, lists and scan history:</b> until you delete your account.</li>
          <li><b>Reviews and photos:</b> until you delete them. If you delete your account, you choose whether your reviews and their photos go too or stay without your name.</li>
          <li><b>Backups:</b> we copy accounts’ names, reviews, lists, follows, votes and reports every night and keep each copy for about two weeks. Things you delete disappear from the copies after that.</li>
          <li><b>Crash reports:</b> about 30 days.</li>
          <li><b>Reports you send us:</b> these stay after you delete your account, but are no longer linked to you.</li>
        </ul>
        <p>A deleted photo can linger for a while in web caches, which keep copies to load pages faster.</p>

        <h2>Your rights</h2>
        <p>You can ask for a copy of your information, or ask us to correct it, delete it, limit how we use it, or pass it to another service. We’ll reply within one month.</p>
        <p><b>You can object</b> at any time to anything we do for our legitimate interests, listed above.</p>
        <p>You can do some of this yourself. Open your profile, then Settings, to change your name or delete your account. You can edit or delete a review from the product’s page.</p>

        <h2>If you’re unhappy</h2>
        <p>Please tell us first, using the contact details above. We’ll confirm we’ve got your complaint within 30 days, look into it and tell you the outcome. You can also complain to the UK’s data protection regulator, the <Out href="https://ico.org.uk/make-a-complaint/">ICO</Out>.</p>

        <h2>Children</h2>
        <p>Tasted isn’t meant for children under 13. Please don’t create an account if you’re younger than that.</p>

        <h2>Changes</h2>
        <p>If we change this policy, we’ll update this page and the date at the top.</p>
      </article>
    </Overlay>
  );
}
