// Every message the app can send. One text serves both ways: the email, and the WhatsApp template that Meta has to approve
// word for word (docs/messages.md). So a changed line here needs a new approval there before it works on WhatsApp again.
//
// A message is a line and a link. It never carries a name, a number, an amount or an answer: those stay behind the sign-in.
// `{home}` is the title of the home. Meta refuses a text that starts or ends with it.
export interface Text { to: string; subject: string; line: string }

export const TEXTS = {
  // ---- a deal, in the order it happens ----
  visit_asked: { to: 'Owner', subject: 'Somebody would like to visit your home', line: 'Somebody asked to visit {home}. Please say yes or no to the day they picked.' },
  visit_answered: { to: 'Tenant', subject: 'The owner answered about your visit', line: 'The owner answered your wish to visit {home}. Open your request to read the answer.' },
  invited: { to: 'Tenant who was added', subject: 'You were added as a tenant', line: 'Somebody added you as a tenant for {home}. Sign in to say yes or no.' },
  request_sent: { to: 'Owner', subject: 'Somebody would like to rent your home', line: 'You have a request to rent {home}. Read it and choose when you are ready.' },
  chosen: { to: 'Tenants', subject: 'The owner chose you', line: 'The owner of {home} chose you and is writing the draft of the agreement. You can read it once it is ready.' },
  stepped_back: { to: 'Tenants', subject: 'The owner went a step back', line: 'The owner of {home} went a step back, so your request waits again. You do not need to do anything now.' },
  draft_ready: { to: 'Tenants', subject: 'Your rent agreement is ready to read', line: 'The draft of the rent agreement for {home} is ready. Read it, then agree or say what should change.' },
  change_asked: { to: 'Owner', subject: 'A tenant asks for a change', line: 'A tenant asks for a change in the draft for {home}. Open the agreement to read it.' },
  tenant_left: { to: 'Owner', subject: 'A tenant left the agreement', line: 'A tenant left the agreement for {home}. Open it to see what comes next.' },
  all_agreed: { to: 'Owner', subject: 'Every tenant agreed', line: 'Every tenant agreed to the draft for {home}. You can send it to be registered now.' },
  to_register: { to: 'Partner broker', subject: 'An agreement is yours to register', line: 'The rent agreement for {home} is agreed by everybody. It is yours to register now.' },
  sent_back: { to: 'Owner', subject: 'The agreement needs a fix', line: 'Your partner sent the agreement for {home} back with a note. Open it to see what needs fixing.' },
  registered: { to: 'Owner and tenants', subject: 'Your rent agreement is registered', line: 'The rent agreement for {home} is registered. You can open your papers at any time.' },
  police_allow: { to: 'Tenants who have not said yes', subject: 'Who may have your details for the police?', line: 'The police verification for {home} waits for you. Open the agreement to say who may have your details.' },
  police_to_do: { to: 'Partner broker, or the owner', subject: 'A police verification is yours to do', line: 'The police verification of the tenants of {home} is yours to do now. Open it to see what the police ask for.' },
  police_back: { to: 'Owner', subject: 'The police verification came back to you', line: 'Your partner gave the police verification for {home} back with a note. Open the agreement to read it.' },
  police_done: { to: 'Owner and tenants', subject: 'The police verification is done', line: 'The police verification for {home} is done. What the police gave is with your papers.' },
  steps_waiting: { to: 'Tenants with a step to do', subject: 'Your steps for moving', line: 'The owner of {home} changed the steps for moving in or out, and at least one of them waits for you. Open the list to see it.' },
  payment_waits: { to: 'Owner or tenants', subject: 'A payment waits for your answer', line: 'Something in the list of payments for {home} waits for your answer. Open the list to read it.' },
  last_day: { to: 'Owner or tenants', subject: 'A last day waits for your answer', line: 'Somebody named a last day for the stay in {home}. Open the agreement to say yes or no.' },
  last_day_answered: { to: 'Owner or tenants', subject: 'There is an answer about the last day', line: 'The last day you named for the stay in {home} has an answer. Open the agreement to read it.' },
  handover_waits: { to: 'Owner or tenants', subject: 'Is this how the home was?', line: 'The other side wrote down how {home} was handed over. Read it, then say yes or change it.' },
  closing: { to: 'Owner or tenants', subject: 'Is everything settled?', line: 'The other side says that nothing is open any more about the stay in {home}. Open the agreement to see where it stands.' },
  over: { to: 'Everybody else in it', subject: 'A request has ended', line: 'The request for {home} has ended. Open it to read why.' },
  // ---- a listing ----
  home_waiting: { to: 'Admins', subject: 'A home waits for review', line: 'A home waits for you to read it and to approve it or send it back.' },
  home_approved: { to: 'Owner', subject: 'Your home is approved', line: 'Your listing {home} is approved. Open it at any time to change the rent or to pause it.' },
  home_sent_back: { to: 'Owner', subject: 'Your listing needs a change', line: 'Your listing {home} came back with a note. Read it, fix what it says and send it again.' },
  still_free: { to: 'Owner, after 30 days', subject: 'Is your home still free?', line: 'It has been 30 days since you last said that {home} is still free. Please say so again, or mark it rented.' },
} satisfies Record<string, Text>;

export type Kind = keyof typeof TEXTS;
export const TEMPLATE_LANGUAGE = 'en';
export const templateName = (kind: Kind) => `eml_${kind}`;
