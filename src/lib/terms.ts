// Terms of Service, in English and Polish (Polish consumers get the contract in
// Polish too). Rendered by src/routes/terms.tsx. Inline marks: **bold**,
// *italic* and [text](/link). When the terms change, update both languages and
// termsLastUpdated in src/lib/legal.ts.

import { minimumAge, privacyEmail } from "@/lib/legal";

export type TermsLanguage = "en" | "pl";
export type TermsBlock = string | { list: string[] };
export type TermsSection = { id: string; title: string; blocks: TermsBlock[] };
export type TermsDocument = {
  title: string;
  intro: string;
  updated: string;
  sections: TermsSection[];
};

const email = privacyEmail;

const en: TermsDocument = {
  title: "Terms of Service",
  intro:
    "The rules for using The Crystal Tavern: your account, the community rules, your content, moderation, cosmetics and Streamer Plans.",
  updated: "Last updated",
  sections: [
    {
      id: "about",
      title: "1. Who we are",
      blocks: [
        `These Terms explain the rules for using The Crystal Tavern at https://thecrystaltavern.com (the "Tavern", "we", "us"). Please read them before you create an account. Our [Privacy Policy](/privacy) explains how we handle personal data and is part of these Terms.`,
        `The Tavern is run by **Artur Bęgier, Poland**. Contact: **${email}**. This is also our single point of contact for members and for authorities under the EU Digital Services Act. You can write to us in English or Polish.`,
        `The Tavern is an independent fan community. It is **not affiliated with, endorsed or sponsored by** Square Enix, Nintendo or any other game publisher. *Final Fantasy*, *The Legend of Zelda* and other game names are trademarks of their owners. We use them only to describe what the community talks about.`,
      ],
    },
    {
      id: "words",
      title: "2. Words we use",
      blocks: [
        {
          list: [
            `**Member**: anyone with a Tavern account.`,
            `**Streamer**: a member given the streamer role, who can publish blog posts, appear on the Live page, set a schedule and give avatar frames.`,
            `**Moderator** and **Administrator**: members who look after the community.`,
            `**Content**: anything members post, including threads, replies, blog posts, comments, profile text, images and links.`,
            `**Cosmetics**: avatar frames and their effects, titles, fan badges and other badges.`,
            `**Streamer Plan**: a paid subscription for streamers (section 9).`,
          ],
        },
      ],
    },
    {
      id: "using",
      title: "3. Using the Tavern",
      blocks: [
        `Anyone can read public pages without an account. To post, vote, follow streamers or wear cosmetics, you need an account.`,
        `You must be **at least ${minimumAge} years old** to create an account.`,
        `You need a current web browser with JavaScript and cookies enabled, and an email address or a Google account. Some features, such as stream previews, rely on third-party services (section 11).`,
        `By creating an account you agree to these Terms. If you don't agree, please don't create an account.`,
        `Our free features are provided as they are. The Tavern is still growing, so features may be added, changed or removed. We'll tell you in advance if a change takes away something you pay for (section 9.9).`,
      ],
    },
    {
      id: "account",
      title: "4. Your account",
      blocks: [
        `Give accurate sign-up details and keep your password safe. Tell us if you think someone else is using your account. You are responsible for what happens on your account, unless it is caused by our own failure.`,
        `Each person may have **one account**. Don't create accounts to get around a sanction, a limit or a free trial.`,
        `Usernames and display names must follow the community rules (section 5). Don't impersonate another person, streamer or brand.`,
        `The streamer, moderator and administrator roles are given by the administrators and can be removed if misused.`,
        `You can delete your account at any time in Profile → Account. The [Privacy Policy](/privacy) explains what happens to your data and Content.`,
      ],
    },
    {
      id: "rules",
      title: "5. Community rules",
      blocks: [
        `The Tavern is for friendly talk about games and streaming. You must not post, link to or do anything that:`,
        {
          list: [
            `is illegal, or encourages or helps someone to break the law;`,
            `harasses, threatens, bullies or stalks anyone, or publishes someone's private information (doxxing);`,
            `attacks people because of who they are, such as their race, ethnicity, nationality, religion, disability, sex, gender identity or sexual orientation;`,
            `is sexually explicit or shows graphic violence. Anything sexual involving minors is strictly forbidden and will be reported to the authorities;`,
            `promotes self-harm or suicide;`,
            `infringes someone else's rights, such as copyright, trademarks or privacy, including links to pirated games, ROMs or cracks;`,
            `is spam, misleading advertising, a scam, phishing or malware;`,
            `impersonates another person, streamer, brand or the Tavern team;`,
            `manipulates the site, for example with fake or bought votes, vote rings or multiple accounts;`,
            `uses bots, scrapers or other automated tools on the Tavern without our written permission, or tries to break, overload or probe its security;`,
            `gets around a sanction, for example with a new account during a ban.`,
          ],
        },
        `Streamers must also follow the rules of the platforms they stream on, and their links must lead to their own channels.`,
      ],
    },
    {
      id: "content",
      title: "6. Your Content",
      blocks: [
        `**You keep ownership** of your Content.`,
        `By posting Content you give us a free, non-exclusive, worldwide licence to host, store, copy, display, adapt (for example resize images or make previews) and share it on the Tavern, and to show it to promote the Tavern (for example in a link preview or a featured post). The licence lasts while the Content is on the Tavern. After that it continues only for backups kept for a limited time and for Content that stays on the site under the Privacy Policy, for example forum replies shown as written by a "Deleted member".`,
        `You confirm that you have the right to post your Content and that it doesn't break these Terms or the law.`,
        `We don't check Content before it is published, but we may review, edit (for example remove personal data or offensive words), hide, archive or remove Content that breaks these Terms or the law.`,
      ],
    },
    {
      id: "moderation",
      title: "7. Moderation, reports and appeals",
      blocks: [
        `**Private messages.** These Terms apply to private messages too. We don't read conversations. If you report a message, moderators see that message and up to four before it. You can block any member so they can't message you.`,
        `**Reporting.** Anyone can report Content with the Report button, or by email, especially for illegal content. Tell us where it is, why you think it is illegal or breaks these Terms, and how to contact you. We handle reports promptly and fairly.`,
        `**What we may do.** We may hide, archive or remove Content, lock discussions, issue a **warning**, **mute** an account (it can read but not post, comment, reply or vote) or **ban** it (it is signed out and can't sign in). Mutes and bans last from 1 to 30 days, or are permanent for serious or repeated breaches. We choose the measure according to how serious the breach is, and may act at once when others are at risk.`,
        `**Reasons.** When we restrict your Content or account, we tell you what we did and why, unless the law forbids it or the Content is spam.`,
        `**Appeals.** You can ask us to review a decision by email **within 6 months**. A person, not an automated system, will review it, and we'll answer without undue delay. You can also use a certified out-of-court dispute settlement body under the Digital Services Act, or go to court.`,
        `We don't sanction accounts by automated decisions. A word filter may mask offensive words.`,
      ],
    },
    {
      id: "cosmetics",
      title: "8. Cosmetics",
      blocks: [
        `Avatar frames, effects, colours, titles, fan badges and other badges are **digital cosmetics** for your profile. They have **no monetary value**, can't be sold, transferred or exchanged for money, and aren't property.`,
        `**Frames** are created by the administrators and assigned to streamers. A streamer may give their frame to their followers, within a limit, and may **take a given frame back** at any time.`,
        `**Titles** are earned automatically for forum and blog activity.`,
        `Some cosmetics depend on a Streamer Plan. Section 9.6 says which ones stay after a plan ends.`,
        `We may change the look of cosmetics or retire them. If a paid feature is affected, section 9.9 applies.`,
      ],
    },
    {
      id: "plans",
      title: "9. Streamer Plans (paid subscriptions)",
      blocks: [
        `*This section applies once paid plans are on sale. Until then, plans are only given by us free of charge, for example to founding streamers.*`,
        `**9.1 What you get.** Streamer Plans are offered for **1 month, 3 months or 12 months**. Longer plans include everything in shorter ones, plus their own extras. The current features, prices and any trial are shown on the Subscription page before you buy. Features marked "planned" are not included until they launch.`,
        `**9.2 Who can buy.** Streamer Plans are for members with the streamer role.`,
        `**9.3 Seller and payment.** Payments are processed by our payment provider, named at checkout. If the provider acts as merchant of record, it sells the plan to you on our behalf, handles payment, invoices and taxes, and its own terms also apply to the purchase. We never see or store your full card details.`,
        `**9.4 Prices and taxes.** Prices are shown in the currency on the Subscription page and include VAT or sales tax where it applies to consumers. The final price is shown before you pay.`,
        `**9.5 Automatic renewal.** Plans **renew automatically** at the end of each period, for the same length and at the price then in force, until you cancel. We'll email you a reminder at least 7 days before a 3-month or yearly plan renews.`,
        `**9.6 Cancelling.** You can cancel at any time on the Subscription page or in the payment provider's customer portal. Cancelling stops the next renewal; your plan stays active until the end of the period you paid for. When a plan ends:`,
        {
          list: [
            `**Rare frame effects** stay on your frame and on the frames you gave, for good;`,
            `**yearly extras** switch off: Legendary effects, the extra frames to give, the Legend badge, being featured on the home page and public follower counts. Members keep the frames you gave them, but you can't give new ones until you're under the normal limit;`,
            `**monthly extras** switch off, such as profile statistics and your own fan badge.`,
          ],
        },
        `**9.7 Free trial.** We may offer a free trial of the **monthly plan only**, **once per person**. It may need a valid payment method and **turns into a paid monthly plan** at the end of the trial unless you cancel before then. We'll remind you at least 3 days before the trial ends. Trials and promotional prices can't be combined unless we say so.`,
        `**9.8 Right of withdrawal (consumers).** If you are a consumer, you may withdraw from a Streamer Plan **within 14 days** of buying it, without giving a reason, by email or through the payment provider. Because the plan starts as soon as you buy it at your request, you get a refund **minus a proportionate amount for the time already used**. If you withdraw, Rare frame effects that came with the plan are removed. Refunds go to the same payment method within 14 days.`,
        `**9.9 Other refunds.** A period that has started is not refunded, except where the law requires it, under 9.8, or if we remove a paid feature you rely on. In that case you may cancel and get a proportionate refund for the rest of the period.`,
        `**9.10 Price changes.** We may change prices for future periods. We'll tell you **at least 30 days** before a new price applies to your renewal, and you can cancel before then.`,
        `**9.11 Failed payments and chargebacks.** If a renewal can't be charged, the plan ends with the paid period. If you open a chargeback for a valid payment, we may suspend paid features and, in clear cases of abuse, the account.`,
        `**9.12 Complimentary plans.** Plans we give for free, such as a "Founding Streamer" plan, last for the period we tell you and don't renew automatically unless agreed.`,
      ],
    },
    {
      id: "complaints",
      title: "10. Complaints about the service",
      blocks: [
        `You can complain about how the Tavern or a Streamer Plan works by emailing **${email}** with your username and a description of the problem. We'll answer **within 14 days**. Complaints about payments may also go to the payment provider. This doesn't limit your statutory rights as a consumer.`,
      ],
    },
    {
      id: "other-services",
      title: "11. Other services",
      blocks: [
        `The Tavern links to or works with services we don't control, such as Twitch, YouTube, Kick, TikTok, Google sign-in, our payment provider and our hosting and email providers. Their own terms and privacy policies apply when you use them. For example, stream previews load directly from Twitch or YouTube. A streamer who connects an account on another platform (for example to show follower counts) confirms they own it, and may disconnect it at any time.`,
      ],
    },
    {
      id: "our-content",
      title: "12. Our content",
      blocks: [
        `The Tavern's design, code, logo, artwork and frame graphics belong to us or our licensors. You may share links and screenshots of public pages. You may not copy the site, its cosmetics or its data (for example by scraping) without our written permission.`,
      ],
    },
    {
      id: "liability",
      title: "13. Liability",
      blocks: [
        `We work to keep the Tavern safe and available, but we can't promise it will always be uninterrupted or error-free, and we may pause it for maintenance.`,
        `We aren't responsible for Content posted by members or for third-party services, but we act when we learn that Content is illegal or breaks these Terms.`,
        `Nothing in these Terms limits liability that can't be limited by law (for example for harm caused intentionally or by gross negligence), or your statutory rights as a consumer, including your rights when a digital service doesn't conform to the contract.`,
        `Where the law allows, our total liability to a member for a paid service is limited to what they paid us in the 12 months before the claim.`,
      ],
    },
    {
      id: "ending",
      title: "14. Ending the agreement",
      blocks: [
        `You can stop using the Tavern and delete your account at any time.`,
        `We may suspend or end an account for serious or repeated breaches of these Terms or the law, or to protect others, as described in section 7. If we end a paying streamer's account for any other reason, we refund the unused part of the plan.`,
        `We may close the Tavern with at least 30 days' notice; paying streamers then get a proportionate refund.`,
      ],
    },
    {
      id: "changes",
      title: "15. Changes to these Terms",
      blocks: [
        `We may update these Terms, for example for new features, payments or legal changes, and show the date of the latest version at the top. For important changes we'll tell members **at least 14 days in advance** by email or on the site; for changes to Streamer Plans, at least 30 days. If you don't agree, you can delete your account or cancel your plan before the change applies. Using the Tavern after a change means you accept it.`,
      ],
    },
    {
      id: "law",
      title: "16. Law and disputes",
      blocks: [
        `These Terms are governed by **Polish law**. If you are a consumer living in another country, you keep the protection of the mandatory rules of that country's law.`,
        `Disputes go to the competent courts in Poland; consumers may also sue in the courts where they live. We're happy to try to settle any problem by email first.`,
        `Consumers in Poland can also get free help from the municipal or district consumer ombudsman (*rzecznik konsumentów*) or the Trade Inspection (*Inspekcja Handlowa*).`,
      ],
    },
    {
      id: "contact",
      title: "17. Contact",
      blocks: [
        `The Crystal Tavern, Artur Bęgier, Poland. Email: **${email}**.`,
        `These Terms are also available [in Polish](/terms?lang=pl). Both versions have the same meaning; for consumers in Poland the Polish version prevails.`,
      ],
    },
  ],
};

const pl: TermsDocument = {
  title: "Regulamin",
  intro:
    "Zasady korzystania z The Crystal Tavern: konto, zasady społeczności, Twoje treści, moderacja, kosmetyki i Plany Streamera.",
  updated: "Ostatnia aktualizacja",
  sections: [
    {
      id: "about",
      title: "1. Kim jesteśmy",
      blocks: [
        `Ten Regulamin określa zasady korzystania z serwisu The Crystal Tavern pod adresem https://thecrystaltavern.com („Tawerna”, „my”). Przeczytaj go, zanim założysz konto. [Polityka prywatności](/privacy) opisuje, jak przetwarzamy dane osobowe, i stanowi część Regulaminu.`,
        `Serwis prowadzi **Artur Bęgier, Polska**. Kontakt: **${email}**. To również nasz punkt kontaktowy dla użytkowników i organów w rozumieniu unijnego aktu o usługach cyfrowych (DSA). Możesz pisać do nas po polsku lub angielsku.`,
        `Tawerna to niezależna społeczność fanów. **Nie jest powiązana z** Square Enix, Nintendo ani innym wydawcą gier, ani przez nich wspierana czy sponsorowana. *Final Fantasy*, *The Legend of Zelda* i inne nazwy gier są znakami towarowymi ich właścicieli. Używamy ich wyłącznie, by opisać, o czym rozmawia społeczność.`,
      ],
    },
    {
      id: "words",
      title: "2. Pojęcia",
      blocks: [
        {
          list: [
            `**Użytkownik**: każda osoba z kontem w Tawernie.`,
            `**Streamer**: Użytkownik z rolą streamera, który może publikować wpisy na blogu, pojawiać się na stronie Live, ustalać harmonogram i rozdawać ramki avatara.`,
            `**Moderator** i **Administrator**: Użytkownicy, którzy opiekują się społecznością.`,
            `**Treści**: wszystko, co publikują Użytkownicy, w tym wątki, odpowiedzi, wpisy na blogu, komentarze, opisy profilu, obrazy i linki.`,
            `**Kosmetyki**: ramki avatara i ich efekty, tytuły, odznaki dla fanów i inne odznaki.`,
            `**Plan Streamera**: płatna subskrypcja dla streamerów (punkt 9).`,
          ],
        },
      ],
    },
    {
      id: "using",
      title: "3. Korzystanie z Tawerny",
      blocks: [
        `Publiczne strony można czytać bez konta. Aby pisać, głosować, obserwować streamerów lub nosić kosmetyki, potrzebne jest konto.`,
        `Konto może założyć osoba, która ukończyła **${minimumAge} lat**.`,
        `Potrzebujesz aktualnej przeglądarki z włączonym JavaScriptem i plikami cookie oraz adresu e-mail lub konta Google. Niektóre funkcje, np. podglądy transmisji, korzystają z usług zewnętrznych (punkt 11).`,
        `Zakładając konto, akceptujesz Regulamin. Jeśli się z nim nie zgadzasz, nie zakładaj konta.`,
        `Bezpłatne funkcje udostępniamy w obecnej postaci. Tawerna się rozwija, więc funkcje mogą być dodawane, zmieniane lub usuwane. Z wyprzedzeniem poinformujemy, jeśli zmiana odbierze coś, za co płacisz (punkt 9.9).`,
      ],
    },
    {
      id: "account",
      title: "4. Twoje konto",
      blocks: [
        `Podaj prawdziwe dane przy rejestracji i chroń swoje hasło. Daj nam znać, jeśli podejrzewasz, że ktoś inny korzysta z Twojego konta. Odpowiadasz za to, co dzieje się na Twoim koncie, chyba że wynika to z naszego zaniedbania.`,
        `Każda osoba może mieć **jedno konto**. Nie zakładaj kont, by obejść sankcję, limit lub darmowy okres próbny.`,
        `Nazwy użytkownika i nazwy wyświetlane muszą być zgodne z zasadami społeczności (punkt 5). Nie podszywaj się pod inne osoby, streamerów ani marki.`,
        `Role streamera, moderatora i administratora nadają administratorzy. Rola może zostać odebrana w razie nadużycia.`,
        `Możesz w każdej chwili usunąć konto w Profil → Account. Co dzieje się wtedy z Twoimi danymi i Treściami, opisuje [Polityka prywatności](/privacy).`,
      ],
    },
    {
      id: "rules",
      title: "5. Zasady społeczności",
      blocks: [
        `Tawerna służy do przyjaznych rozmów o grach i streamowaniu. Zabronione jest publikowanie, linkowanie lub robienie czegokolwiek, co:`,
        {
          list: [
            `jest niezgodne z prawem albo zachęca lub pomaga do łamania prawa;`,
            `nęka, grozi, zastrasza lub uporczywie prześladuje innych albo ujawnia czyjeś prywatne dane (doxxing);`,
            `atakuje ludzi z powodu tego, kim są, np. ich rasy, pochodzenia etnicznego, narodowości, wyznania, niepełnosprawności, płci, tożsamości płciowej lub orientacji seksualnej;`,
            `ma charakter jednoznacznie seksualny lub przedstawia drastyczną przemoc. Wszelkie treści seksualne z udziałem małoletnich są bezwzględnie zakazane i zgłaszamy je organom ścigania;`,
            `propaguje samookaleczenia lub samobójstwo;`,
            `narusza prawa innych osób, np. prawa autorskie, znaki towarowe lub prywatność, w tym linki do pirackich gier, ROM-ów lub cracków;`,
            `jest spamem, wprowadzającą w błąd reklamą, oszustwem, phishingiem lub złośliwym oprogramowaniem;`,
            `podszywa się pod inną osobę, streamera, markę lub zespół Tawerny;`,
            `manipuluje serwisem, np. fałszywymi lub kupionymi głosami, zmową w głosowaniu lub wieloma kontami;`,
            `korzysta w Tawernie z botów, scraperów lub innych narzędzi automatycznych bez naszej pisemnej zgody albo próbuje złamać, przeciążyć lub sprawdzać zabezpieczenia serwisu;`,
            `służy obejściu sankcji, np. założenie nowego konta w trakcie bana.`,
          ],
        },
        `Streamerzy muszą też przestrzegać zasad platform, na których nadają, a ich linki muszą prowadzić do ich własnych kanałów.`,
      ],
    },
    {
      id: "content",
      title: "6. Twoje Treści",
      blocks: [
        `**Twoje Treści pozostają Twoją własnością.**`,
        `Publikując Treści, udzielasz nam nieodpłatnej, niewyłącznej, nieograniczonej terytorialnie licencji na ich przechowywanie, zwielokrotnianie, wyświetlanie, dostosowywanie (np. zmianę rozmiaru obrazów lub tworzenie podglądów) i udostępnianie w Tawernie oraz na pokazywanie ich w celu promocji Tawerny (np. w podglądzie linku lub wyróżnionym wpisie). Licencja trwa, dopóki Treść jest w Tawernie. Później obowiązuje tylko w zakresie kopii zapasowych przechowywanych przez ograniczony czas oraz Treści, które pozostają w serwisie zgodnie z Polityką prywatności, np. odpowiedzi na forum oznaczonych jako napisane przez „Deleted member”.`,
        `Potwierdzasz, że masz prawo publikować swoje Treści i że nie naruszają one Regulaminu ani prawa.`,
        `Nie sprawdzamy Treści przed publikacją, ale możemy je przeglądać, edytować (np. usuwać dane osobowe lub obraźliwe słowa), ukrywać, archiwizować lub usuwać, jeśli naruszają Regulamin lub prawo.`,
      ],
    },
    {
      id: "moderation",
      title: "7. Moderacja, zgłoszenia i odwołania",
      blocks: [
        `**Wiadomości prywatne.** Regulamin obowiązuje także w wiadomościach prywatnych. Nie czytamy rozmów. Jeśli zgłosisz wiadomość, moderatorzy zobaczą ją oraz maksymalnie cztery wcześniejsze. Każdego użytkownika możesz zablokować, żeby nie mógł do Ciebie pisać.`,
        `**Zgłoszenia.** Każdy może zgłosić Treść przyciskiem Report lub e-mailem, zwłaszcza treści nielegalne. Wskaż, gdzie się znajduje, dlaczego uważasz ją za nielegalną lub sprzeczną z Regulaminem, i jak się z Tobą skontaktować. Zgłoszenia rozpatrujemy niezwłocznie i rzetelnie.`,
        `**Co możemy zrobić.** Możemy ukryć, zarchiwizować lub usunąć Treść, zamknąć dyskusję, udzielić **ostrzeżenia**, **wyciszyć** konto (może czytać, ale nie może pisać, komentować, odpowiadać ani głosować) lub je **zablokować** (zostaje wylogowane i nie może się zalogować). Wyciszenie i blokada trwają od 1 do 30 dni, a przy poważnych lub powtarzających się naruszeniach mogą być bezterminowe. Środek dobieramy do wagi naruszenia i możemy działać natychmiast, gdy zagrożeni są inni.`,
        `**Uzasadnienie.** Gdy ograniczamy Twoje Treści lub konto, informujemy, co zrobiliśmy i dlaczego, chyba że zabrania tego prawo lub chodzi o spam.`,
        `**Odwołania.** Możesz poprosić o ponowne rozpatrzenie decyzji e-mailem **w ciągu 6 miesięcy**. Sprawę rozpatrzy człowiek, nie system automatyczny, a odpowiemy bez zbędnej zwłoki. Możesz też skorzystać z certyfikowanego organu pozasądowego rozstrzygania sporów na podstawie DSA lub wystąpić do sądu.`,
        `Nie nakładamy sankcji w drodze zautomatyzowanych decyzji. Filtr słów może maskować obraźliwe wyrazy.`,
      ],
    },
    {
      id: "cosmetics",
      title: "8. Kosmetyki",
      blocks: [
        `Ramki avatara, efekty, kolory, tytuły, odznaki dla fanów i inne odznaki to **cyfrowe kosmetyki** profilu. **Nie mają wartości pieniężnej**, nie można ich sprzedać, przenieść ani wymienić na pieniądze i nie stanowią własności.`,
        `**Ramki** tworzą administratorzy i przypisują je streamerom. Streamer może rozdawać swoją ramkę swoim obserwującym, w ramach limitu, i może w każdej chwili **odebrać rozdaną ramkę**.`,
        `**Tytuły** przyznawane są automatycznie za aktywność na forum i blogu.`,
        `Niektóre kosmetyki zależą od Planu Streamera. Punkt 9.6 określa, które zostają po zakończeniu planu.`,
        `Możemy zmieniać wygląd kosmetyków lub je wycofywać. Jeśli dotyczy to funkcji płatnej, stosuje się punkt 9.9.`,
      ],
    },
    {
      id: "plans",
      title: "9. Plany Streamera (płatne subskrypcje)",
      blocks: [
        `*Ten punkt stosuje się od chwili, gdy plany będą dostępne w sprzedaży. Do tego czasu przyznajemy je wyłącznie nieodpłatnie, np. streamerom-założycielom.*`,
        `**9.1 Co obejmują.** Plany Streamera oferujemy na **1 miesiąc, 3 miesiące lub 12 miesięcy**. Dłuższy plan obejmuje wszystko z krótszych oraz własne dodatki. Aktualne funkcje, ceny i ewentualny okres próbny są podane na stronie Subscription przed zakupem. Funkcje oznaczone jako „planned” nie są objęte planem, dopóki nie zostaną uruchomione.`,
        `**9.2 Kto może kupić.** Plany Streamera są przeznaczone dla Użytkowników z rolą streamera.`,
        `**9.3 Sprzedawca i płatność.** Płatności obsługuje nasz operator płatności wskazany przy zakupie. Jeśli operator działa jako sprzedawca (merchant of record), sprzedaje Ci plan w naszym imieniu, obsługuje płatność, faktury i podatki, a do zakupu stosuje się także jego regulamin. Nie widzimy ani nie przechowujemy pełnych danych Twojej karty.`,
        `**9.4 Ceny i podatki.** Ceny są podane w walucie wskazanej na stronie Subscription i zawierają VAT lub podatek od sprzedaży, jeśli dotyczy on konsumentów. Ostateczna cena jest widoczna przed zapłatą.`,
        `**9.5 Automatyczne odnawianie.** Plany **odnawiają się automatycznie** na koniec każdego okresu, na ten sam czas i po cenie obowiązującej w dniu odnowienia, dopóki ich nie anulujesz. Co najmniej 7 dni przed odnowieniem planu 3-miesięcznego lub rocznego wyślemy przypomnienie e-mailem.`,
        `**9.6 Anulowanie.** Możesz anulować plan w każdej chwili na stronie Subscription lub w panelu klienta operatora płatności. Anulowanie wstrzymuje kolejne odnowienie, a plan działa do końca opłaconego okresu. Po zakończeniu planu:`,
        {
          list: [
            `**efekty ramek Rare** zostają na stałe na Twojej ramce i na ramkach, które rozdałeś;`,
            `**dodatki planu rocznego** wyłączają się: efekty Legendary, dodatkowe ramki do rozdania, odznaka Legend, wyróżnienie na stronie głównej i publiczne liczby obserwujących. Użytkownicy zachowują rozdane ramki, ale nowych nie rozdasz, dopóki nie zejdziesz poniżej zwykłego limitu;`,
            `**dodatki planu miesięcznego** wyłączają się, np. statystyki profilu i własna odznaka dla fanów.`,
          ],
        },
        `**9.7 Okres próbny.** Możemy oferować darmowy okres próbny **wyłącznie planu miesięcznego**, **jeden raz na osobę**. Może on wymagać podania metody płatności i po jego zakończeniu **przechodzi w płatny plan miesięczny**, chyba że anulujesz go wcześniej. Przypomnimy o tym co najmniej 3 dni przed końcem okresu próbnego. Okresów próbnych i cen promocyjnych nie łączy się, chyba że wskażemy inaczej.`,
        `**9.8 Prawo odstąpienia (konsumenci).** Jeśli jesteś konsumentem, możesz odstąpić od umowy o Plan Streamera **w ciągu 14 dni** od zakupu, bez podawania przyczyny, e-mailem lub za pośrednictwem operatora płatności. Ponieważ na Twoje żądanie plan zaczyna działać od razu po zakupie, otrzymasz zwrot **pomniejszony proporcjonalnie o czas, przez który plan już działał**. Po odstąpieniu efekty ramek Rare uzyskane z planu zostają usunięte. Zwrot nastąpi tą samą metodą płatności w ciągu 14 dni.`,
        `**9.9 Inne zwroty.** Za rozpoczęty okres nie zwracamy płatności, chyba że wymaga tego prawo, zachodzi przypadek z punktu 9.8 albo usuniemy płatną funkcję, z której korzystasz. W takim wypadku możesz anulować plan i otrzymać proporcjonalny zwrot za pozostały czas.`,
        `**9.10 Zmiany cen.** Możemy zmieniać ceny na kolejne okresy. Poinformujemy o tym **co najmniej 30 dni** przed odnowieniem po nowej cenie, a do tego czasu możesz anulować plan.`,
        `**9.11 Nieudane płatności i chargeback.** Jeśli nie uda się pobrać opłaty za odnowienie, plan kończy się wraz z opłaconym okresem. Jeśli zgłosisz chargeback prawidłowej płatności, możemy zawiesić funkcje płatne, a w oczywistych przypadkach nadużycia także konto.`,
        `**9.12 Plany nieodpłatne.** Plany przyznane przez nas za darmo, np. plan „Founding Streamer”, trwają przez wskazany okres i nie odnawiają się automatycznie, chyba że ustalimy inaczej.`,
      ],
    },
    {
      id: "complaints",
      title: "10. Reklamacje",
      blocks: [
        `Reklamację dotyczącą działania Tawerny lub Planu Streamera możesz złożyć e-mailem na adres **${email}**, podając nazwę użytkownika i opis problemu. Odpowiemy **w ciągu 14 dni**. Reklamacje dotyczące płatności możesz też kierować do operatora płatności. Nie ogranicza to Twoich ustawowych praw konsumenta.`,
      ],
    },
    {
      id: "other-services",
      title: "11. Usługi zewnętrzne",
      blocks: [
        `Tawerna zawiera linki do usług, na które nie mamy wpływu, lub z nimi współpracuje, np. Twitch, YouTube, Kick, TikTok, logowanie Google, nasz operator płatności oraz dostawcy hostingu i poczty. Korzystając z nich, podlegasz ich regulaminom i politykom prywatności. Na przykład podglądy transmisji ładują się bezpośrednio z Twitcha lub YouTube'a. Streamer, który łączy konto na innej platformie (np. żeby pokazać liczbę obserwujących), potwierdza, że jest jego właścicielem, i może je w każdej chwili odłączyć.`,
      ],
    },
    {
      id: "our-content",
      title: "12. Nasze treści",
      blocks: [
        `Wygląd, kod, logo, grafiki i grafiki ramek Tawerny należą do nas lub naszych licencjodawców. Możesz udostępniać linki i zrzuty ekranu publicznych stron. Bez naszej pisemnej zgody nie możesz kopiować serwisu, jego kosmetyków ani danych (np. przez scraping).`,
      ],
    },
    {
      id: "liability",
      title: "13. Odpowiedzialność",
      blocks: [
        `Dbamy o bezpieczeństwo i dostępność Tawerny, ale nie gwarantujemy, że będzie działać zawsze bez przerw i błędów. Możemy ją czasowo wyłączyć na potrzeby konserwacji.`,
        `Nie odpowiadamy za Treści publikowane przez Użytkowników ani za usługi zewnętrzne, ale reagujemy, gdy dowiemy się, że Treść jest nielegalna lub narusza Regulamin.`,
        `Regulamin nie ogranicza odpowiedzialności, której nie można ograniczyć zgodnie z prawem (np. za szkodę wyrządzoną umyślnie lub przez rażące niedbalstwo), ani Twoich ustawowych praw konsumenta, w tym praw w razie niezgodności usługi cyfrowej z umową.`,
        `W zakresie dozwolonym przez prawo nasza łączna odpowiedzialność wobec Użytkownika z tytułu usługi płatnej jest ograniczona do kwoty, którą nam zapłacił w ciągu 12 miesięcy przed zgłoszeniem roszczenia.`,
      ],
    },
    {
      id: "ending",
      title: "14. Rozwiązanie umowy",
      blocks: [
        `Możesz w każdej chwili przestać korzystać z Tawerny i usunąć konto.`,
        `Możemy zawiesić lub usunąć konto w razie poważnego lub powtarzającego się naruszenia Regulaminu lub prawa albo w celu ochrony innych, zgodnie z punktem 7. Jeśli usuniemy konto płacącego streamera z innego powodu, zwrócimy niewykorzystaną część planu.`,
        `Możemy zamknąć Tawernę z co najmniej 30-dniowym wyprzedzeniem. Płacący streamerzy otrzymają wtedy proporcjonalny zwrot.`,
      ],
    },
    {
      id: "changes",
      title: "15. Zmiany Regulaminu",
      blocks: [
        `Możemy zmieniać Regulamin, np. w związku z nowymi funkcjami, płatnościami lub zmianą prawa. Datę aktualnej wersji podajemy na górze strony. O istotnych zmianach poinformujemy Użytkowników **co najmniej 14 dni wcześniej** e-mailem lub w serwisie, a o zmianach dotyczących Planów Streamera co najmniej 30 dni wcześniej. Jeśli się nie zgadzasz, możesz usunąć konto lub anulować plan przed wejściem zmian w życie. Dalsze korzystanie z Tawerny po zmianie oznacza jej akceptację.`,
      ],
    },
    {
      id: "law",
      title: "16. Prawo i spory",
      blocks: [
        `Regulamin podlega **prawu polskiemu**. Jeśli jesteś konsumentem mieszkającym w innym państwie, zachowujesz ochronę bezwzględnie obowiązujących przepisów prawa tego państwa.`,
        `Spory rozstrzygają właściwe sądy polskie. Konsument może też wytoczyć powództwo przed sądem właściwym dla swojego miejsca zamieszkania. Chętnie spróbujemy najpierw rozwiązać problem e-mailowo.`,
        `Konsumenci w Polsce mogą też skorzystać z bezpłatnej pomocy miejskiego lub powiatowego rzecznika konsumentów albo Inspekcji Handlowej.`,
      ],
    },
    {
      id: "contact",
      title: "17. Kontakt",
      blocks: [
        `The Crystal Tavern, Artur Bęgier, Polska. E-mail: **${email}**.`,
        `Regulamin jest dostępny także [po angielsku](/terms). Obie wersje mają tę samą treść. Dla konsumentów w Polsce rozstrzygająca jest wersja polska.`,
      ],
    },
  ],
};

export const termsDocuments: Record<TermsLanguage, TermsDocument> = { en, pl };
