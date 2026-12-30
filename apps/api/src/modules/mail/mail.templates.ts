import { SendMailInput } from "./mail.service";

/** Subject, body and category of an email; the recipient is added by the caller. */
export type MailContent = Omit<SendMailInput, "to">;

const BRAND = "#df5136";
const BG = "#f4f5f7";
const BORDER = "#e5e7eb";
const TEXT = "#111827";
const MUTED = "#6b7280";

export function escapeHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

type LayoutInput = {
  title: string;
  preheader: string;
  /** Already-escaped HTML paragraphs. */
  body: string;
  action?: { label: string; url: string };
  footer?: string;
};

function layout({ title, preheader, body, action, footer }: LayoutInput) {
  const safeUrl = action ? escapeHtml(action.url) : "";
  const button = action
    ? `<table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin:24px 0">
         <tr>
           <td style="border-radius:8px;background:${BRAND}">
             <a href="${safeUrl}" style="display:inline-block;padding:12px 24px;color:#ffffff;text-decoration:none;border-radius:8px;font-weight:600;font-size:15px">${escapeHtml(action.label)}</a>
           </td>
         </tr>
       </table>
       <p style="font-size:13px;line-height:1.5;color:${MUTED};margin:0 0 8px">
         Se il pulsante non funziona, copia questo indirizzo nel browser:<br>
         <a href="${safeUrl}" style="color:${BRAND};word-break:break-all">${safeUrl}</a>
       </p>`
    : "";

  return `<!doctype html>
<html lang="it">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width,initial-scale=1">
    <title>${escapeHtml(title)}</title>
  </head>
  <body style="margin:0;padding:0;background:${BG};font-family:Arial,Helvetica,sans-serif;color:${TEXT}">
    <span style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all">${escapeHtml(preheader)}</span>
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background:${BG};padding:32px 16px">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:560px;background:#ffffff;border:1px solid ${BORDER};border-radius:10px;overflow:hidden">
            <tr>
              <td style="background:${BRAND};padding:18px 28px">
                <span style="font-size:18px;font-weight:700;color:#ffffff;letter-spacing:0.2px">CourtVision</span>
              </td>
            </tr>
            <tr>
              <td style="padding:28px;font-size:15px;line-height:1.6;color:${TEXT}">
                <h1 style="font-size:20px;line-height:1.3;margin:0 0 16px;color:${TEXT}">${escapeHtml(title)}</h1>
                ${body}
                ${button}
                ${footer ? `<p style="font-size:13px;line-height:1.5;color:${MUTED};margin:24px 0 0;border-top:1px solid ${BORDER};padding-top:16px">${escapeHtml(footer)}</p>` : ""}
              </td>
            </tr>
            <tr>
              <td style="background:#f9fafb;border-top:1px solid ${BORDER};padding:14px 28px;font-size:12px;color:${MUTED}">
                Email automatica inviata da CourtVision — Gestionale per societa' di basket.
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

function paragraph(text: string) {
  return `<p style="margin:0 0 14px">${escapeHtml(text)}</p>`;
}

export function verifyEmailTemplate(name: string, verifyUrl: string): MailContent {
  return {
    category: "email_verification",
    subject: "Verifica la tua email",
    html: layout({
      title: "Conferma il tuo indirizzo email",
      preheader: "Attiva il tuo account CourtVision confermando il tuo indirizzo email.",
      body: paragraph(`Ciao ${name}, usa il pulsante qui sotto per attivare il tuo account CourtVision.`),
      action: { label: "Verifica email", url: verifyUrl },
      footer: "Il link scade tra 24 ore. Se non hai richiesto tu questa registrazione puoi ignorare il messaggio.",
    }),
    text: `Ciao ${name}, verifica la tua email aprendo questo link: ${verifyUrl}`,
  };
}

export function passwordResetTemplate(name: string, resetUrl: string, expiryMinutes: number): MailContent {
  return {
    category: "password_reset",
    subject: "Reimposta la tua password",
    html: layout({
      title: "Reimposta la tua password",
      preheader: "Richiesta di reimpostazione della password per il tuo account CourtVision.",
      body:
        paragraph(`Ciao ${name}, abbiamo ricevuto una richiesta di reimpostazione della password del tuo account CourtVision.`) +
        paragraph("Se non sei stato tu, ignora questa email: la password attuale resta valida."),
      action: { label: "Reimposta password", url: resetUrl },
      footer: `Il link scade tra ${expiryMinutes} minuti e puo' essere usato una sola volta.`,
    }),
    text: `Ciao ${name}, reimposta la tua password aprendo questo link (scade tra ${expiryMinutes} minuti): ${resetUrl}`,
  };
}

export function assignmentTemplate(
  name: string,
  organizationName: string,
  teamName: string | null,
  loginUrl: string,
): MailContent {
  const where = teamName ? `${organizationName}, squadra ${teamName}` : organizationName;
  return {
    category: "assignment",
    subject: `Sei stato assegnato a ${organizationName}`,
    html: layout({
      title: "Benvenuto in squadra",
      preheader: `Il tuo profilo e' stato assegnato a ${where}.`,
      body:
        paragraph(`Ciao ${name}, il tuo profilo e' stato assegnato a ${where}.`) +
        paragraph("Da ora puoi consultare calendario, partite e documenti della societa' dal tuo account."),
      action: { label: "Vai al gestionale", url: loginUrl },
    }),
    text: `Ciao ${name}, il tuo profilo e' stato assegnato a ${where}. Accedi al gestionale: ${loginUrl}`,
  };
}

export function paymentReminderTemplate(
  name: string,
  amount: string,
  dueDate: string,
  overdue: boolean,
  loginUrl: string,
  description?: string,
): MailContent {
  const cleanDescription = description?.trim();
  const detailLine = cleanDescription ? ` Causale: ${cleanDescription}.` : "";
  return {
    category: "payment_reminder",
    subject: overdue ? `Quota scaduta del ${dueDate}` : `Quota in scadenza il ${dueDate}`,
    html: layout({
      title: overdue ? "Hai una quota scaduta" : "Hai una quota in scadenza",
      preheader: overdue
        ? `Quota di ${amount} scaduta il ${dueDate}.`
        : `Quota di ${amount} in scadenza il ${dueDate}.`,
      body:
        paragraph(
          overdue
            ? `Ciao ${name}, risulta non saldata una quota di ${amount} con scadenza ${dueDate}.${detailLine}`
            : `Ciao ${name}, ti ricordiamo la quota di ${amount} in scadenza il ${dueDate}.${detailLine}`,
        ) + paragraph("Se hai gia' effettuato il pagamento puoi ignorare questo messaggio."),
      action: { label: "Vedi i pagamenti", url: loginUrl },
      footer: "Per qualsiasi dubbio contatta la segreteria della societa'.",
    }),
    text: overdue
      ? `Ciao ${name}, risulta non saldata una quota di ${amount} scaduta il ${dueDate}.${detailLine} Dettagli: ${loginUrl}`
      : `Ciao ${name}, quota di ${amount} in scadenza il ${dueDate}.${detailLine} Dettagli: ${loginUrl}`,
  };
}

export function trainingCreatedTemplate(
  name: string,
  training: { title: string; teamName: string; when: string; location: string; notes?: string | null },
  calendarUrl: string,
): MailContent {
  const notes = training.notes?.trim();
  return {
    category: "training",
    subject: `Nuovo allenamento: ${training.when}`,
    html: layout({
      title: "Conferma la tua presenza",
      preheader: `${training.title}, ${training.when}. Rispondi se ci sarai.`,
      body:
        paragraph(`Ciao ${name}, e' stato aggiunto un allenamento per la squadra ${training.teamName}.`) +
        paragraph(`${training.title}: ${training.when}, ${training.location}.`) +
        (notes ? paragraph(`Note: ${notes}`) : "") +
        paragraph("Devi indicare se sarai presente o assente prima dell'inizio."),
      action: { label: "Rispondi ora", url: calendarUrl },
    }),
    text: `Ciao ${name}, nuovo allenamento per la squadra ${training.teamName}. ${training.title}: ${training.when}, ${training.location}.${notes ? ` Note: ${notes}.` : ""} Indica se sarai presente o assente: ${calendarUrl}`,
  };
}

export function testEmailTemplate(provider: string): MailContent {
  return {
    category: "test",
    subject: "CourtVision - email di prova",
    html: layout({
      title: "Configurazione email funzionante",
      preheader: `Email di prova inviata tramite ${provider}.`,
      body:
        paragraph("Se leggi questo messaggio, l'invio delle email di CourtVision funziona correttamente.") +
        paragraph(`Provider attivo: ${provider}.`),
      footer: "Questo e' un messaggio diagnostico inviato dalla console amministratore.",
    }),
    text: `Se leggi questo messaggio, l'invio delle email di CourtVision funziona correttamente. Provider attivo: ${provider}.`,
  };
}
