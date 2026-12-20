import nodemailer from "nodemailer";

let transporter = null;

export const initMailer = () => {
  const { SMTP_HOST, SMTP_USER, SMTP_PASSWORD } = process.env;
  const host = SMTP_HOST || "mx.polpomail.com";
  const port = Number(process.env.SMTP_PORT) || 465;

  if (!SMTP_USER || !SMTP_PASSWORD) {
    console.log("⚠️  SMTP not configured (SMTP_USER / SMTP_PASSWORD) — email delivery disabled.");
    return;
  }

  transporter = nodemailer.createTransport({
    host,
    port,
    secure: port === 465, // 465 = SSL; other ports must upgrade with STARTTLS
    requireTLS: port !== 465,
    auth: { user: SMTP_USER, pass: SMTP_PASSWORD },
    // Fail fast if the host blocks SMTP, so the contact form does not hang
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 20000,
  });

  // Verify connection (a failure here is only logged; each send tries again)
  transporter.verify((error) => {
    if (error) {
      console.error(`❌ SMTP connection failed (${host}:${port}):`, error.message);
    } else {
      console.log(`✅ SMTP connected (${host}:${port}).`);
    }
  });
};

// Visitor text is untrusted: escape it before it goes into the HTML email.
const esc = (value) =>
  String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
// Header values must stay on one line
const oneLine = (value) => String(value ?? "").replace(/\s+/g, " ").trim();

export const sendInquiryEmail = async ({ name, business, email, phone, country, service, budget, message, offer }) => {
  if (!transporter) {
    console.warn("Mailer not configured — skipping email.");
    return { sent: false, reason: "Mailer not configured" };
  }

  const safe = {
    name: esc(name),
    business: esc(business),
    email: esc(email),
    phone: esc(phone),
    country: esc(country || "Not specified"),
    service: esc(service || "General"),
    budget: esc(budget || "Not specified"),
    message: esc(message),
    offer: esc(offer),
  };

  const toEmail = process.env.CONTACT_RECEIVE_EMAIL || process.env.SMTP_FROM || process.env.SMTP_USER;
  const fromEmail = process.env.SMTP_FROM || process.env.SMTP_USER; // SMTP_FROM can be an alias

  const mailOptions = {
    from: `"MakeOnward" <${fromEmail}>`,
    to: toEmail,
    ...(email ? { replyTo: email } : {}),
    subject: `🔔 New Inquiry from ${oneLine(name)} — ${oneLine(service || "General")}`,
    html: `
<table width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color: #000000; padding: 40px 20px;">
  <tr>
    <td align="center">
      <table width="600" cellpadding="0" cellspacing="0" border="0" style="background-color: #0b0b0c; border-radius: 16px; overflow: hidden; font-family: 'Segoe UI', Arial, sans-serif; text-align: left; border: 1px solid #222; margin: 0 auto;">
        <tr>
          <td style="background: linear-gradient(135deg, #0b0b0c 0%, #2a1609 100%); background-color: #141415; padding: 32px 28px 20px;">
            <h1 style="font-size: 22px; margin: 0 0 4px; color: #ffffff;">📩 New Client Inquiry</h1>
            <p style="font-size: 13px; color: #71717a; margin: 0;">MakeOnward — Studio CMS</p>
          </td>
        </tr>
        <tr>
          <td style="padding: 28px; background-color: #0b0b0c;">
            <table width="100%" cellpadding="0" cellspacing="0" border="0">
              <tr>
                <td style="padding: 10px 0; color: #71717a; font-size: 13px; width: 120px; vertical-align: top;">Name</td>
                <td style="padding: 10px 0; color: #ffffff; font-size: 14px; font-weight: 600;">${safe.name}</td>
              </tr>
              ${safe.business ? `<tr>
                <td style="padding: 10px 0; color: #71717a; font-size: 13px; vertical-align: top;">Business</td>
                <td style="padding: 10px 0; color: #d4d4d8; font-size: 14px;">${safe.business}</td>
              </tr>` : ""}
              ${safe.email ? `<tr>
                <td style="padding: 10px 0; color: #71717a; font-size: 13px; vertical-align: top;">Email</td>
                <td style="padding: 10px 0; color: #d4d4d8; font-size: 14px;"><a href="mailto:${safe.email}" style="color: #ff8a33; text-decoration: underline;">${safe.email}</a></td>
              </tr>` : ""}
              ${safe.phone ? `<tr>
                <td style="padding: 10px 0; color: #71717a; font-size: 13px; vertical-align: top;">Phone</td>
                <td style="padding: 10px 0; color: #d4d4d8; font-size: 14px;"><a href="tel:${safe.phone.replace(/[^0-9+]/g, "")}" style="color: #ff8a33; text-decoration: underline;">${safe.phone}</a></td>
              </tr>` : ""}
              <tr>
                <td style="padding: 10px 0; color: #71717a; font-size: 13px; vertical-align: top;">Country</td>
                <td style="padding: 10px 0; color: #d4d4d8; font-size: 14px;">${safe.country}</td>
              </tr>
              <tr>
                <td style="padding: 10px 0; color: #71717a; font-size: 13px; vertical-align: top;">Service</td>
                <td style="padding: 10px 0; color: #d4d4d8; font-size: 14px;">${safe.service}</td>
              </tr>
              <tr>
                <td style="padding: 10px 0; color: #71717a; font-size: 13px; vertical-align: top;">Budget</td>
                <td style="padding: 10px 0; color: #d4d4d8; font-size: 14px;">${safe.budget}</td>
              </tr>
              ${safe.offer ? `<tr>
                <td style="padding: 10px 0; color: #71717a; font-size: 13px; vertical-align: top;">Offer</td>
                <td style="padding: 10px 0; color: #ff8a33; font-size: 14px; font-weight: 600;">${safe.offer}</td>
              </tr>` : ""}
            </table>
            <div style="margin-top: 20px; padding: 16px; background-color: #111115; border: 1px solid #222222; border-radius: 10px;">
              <p style="color: #71717a; font-size: 12px; margin: 0 0 8px; text-transform: uppercase; letter-spacing: 0.08em;">Message</p>
              <p style="color: #ffffff; font-size: 14px; line-height: 1.7; margin: 0; white-space: pre-wrap;">${safe.message}</p>
            </div>
          </td>
        </tr>
        <tr>
          <td style="padding: 16px 28px; border-top: 1px solid #2a2928; text-align: center; background-color: #0b0b0c;">
            <p style="font-size: 11px; color: #52525b; margin: 0;">Sent via MakeOnward Studio CMS</p>
          </td>
        </tr>
      </table>
    </td>
  </tr>
</table>
    `,
  };

  try {
    const info = await transporter.sendMail(mailOptions);
    console.log(`📧 Inquiry email sent to ${toEmail} (ID: ${info.messageId})`);
    return { sent: true, messageId: info.messageId };
  } catch (err) {
    console.error("Email send failed:", err.message);
    return { sent: false, reason: err.message };
  }
};

export const sendAutoReplyEmail = async ({ name, email, service, offerPercent = 0 }) => {
  if (!transporter) return { sent: false, reason: "Mailer not configured" };

  const safe = {
    name: esc(name),
    service: esc(service || "General"),
  };

  const fromEmail = process.env.SMTP_FROM || process.env.SMTP_USER; // SMTP_FROM can be an alias

  const mailOptions = {
    from: `"MakeOnward" <${fromEmail}>`,
    to: email,
    subject: `We've received your inquiry!`,
    html: `
<table width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color: #000000; padding: 40px 20px;">
  <tr>
    <td align="center">
      <table width="600" cellpadding="0" cellspacing="0" border="0" style="background-color: #0b0b0c; border-radius: 16px; overflow: hidden; font-family: 'Segoe UI', Arial, sans-serif; text-align: left; border: 1px solid #222; margin: 0 auto;">
        <tr>
          <td style="background: linear-gradient(135deg, #0b0b0c 0%, #2a1609 100%); background-color: #141415; padding: 32px 28px 20px;">
            <h1 style="font-size: 22px; margin: 0 0 4px; color: #ffffff;">✨ Inquiry Received</h1>
            <p style="font-size: 13px; color: #71717a; margin: 0;">MakeOnward</p>
          </td>
        </tr>
        <tr>
          <td style="padding: 28px; background-color: #0b0b0c;">
            <p style="color: #ffffff; font-size: 15px; line-height: 1.6; margin-top: 0;">Hi ${safe.name},</p>
            <p style="color: #d4d4d8; font-size: 15px; line-height: 1.6;">Thank you for reaching out to MakeOnward! We have received your inquiry regarding <strong>${safe.service}</strong> and will get back to you shortly.</p>
            ${offerPercent ? `<p style="color: #ffffff; font-size: 15px; line-height: 1.6;">Your Christmas offer is reserved: <strong style="color: #ff8a33;">${Number(offerPercent)}% off</strong> your project.</p>` : ""}
            <p style="color: #d4d4d8; font-size: 15px; line-height: 1.6;">In the meantime, feel free to check out our recent work or reply directly to this email if you have any immediate questions.</p>
            <p style="color: #d4d4d8; font-size: 15px; line-height: 1.6; margin-bottom: 0; margin-top: 24px;">Best regards,<br>The MakeOnward Team</p>
          </td>
        </tr>
        <tr>
          <td style="padding: 16px 28px; border-top: 1px solid #2a2928; text-align: center; background-color: #0b0b0c;">
            <p style="font-size: 11px; color: #52525b; margin: 0;">© MakeOnward</p>
          </td>
        </tr>
      </table>
    </td>
  </tr>
</table>
    `,
  };

  try {
    const info = await transporter.sendMail(mailOptions);
    console.log(`📧 Auto-reply sent to ${email} (ID: ${info.messageId})`);
    return { sent: true, messageId: info.messageId };
  } catch (err) {
    console.error("Auto-reply email send failed:", err.message);
    return { sent: false, reason: err.message };
  }
};

export const sendPasswordResetEmail = async ({ name, email, temporaryPassword, resetUrl }) => {
  if (!transporter) {
    console.warn("Mailer not configured — skipping password reset email.");
    return { sent: false, reason: "Mailer not configured" };
  }

  const safe = {
    name: esc(name || "Administrator"),
    email: esc(email),
    temporaryPassword: esc(temporaryPassword),
    resetUrl: esc(resetUrl || "https://www.makeonward.com/admin"),
  };

  const fromEmail = process.env.SMTP_FROM || process.env.SMTP_USER;

  const mailOptions = {
    from: `"MakeOnward Studio" <${fromEmail}>`,
    to: email,
    subject: `🔐 Your Admin Password Reset Code — MakeOnward`,
    html: `
<table width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color: #000000; padding: 40px 20px;">
  <tr>
    <td align="center">
      <table width="600" cellpadding="0" cellspacing="0" border="0" style="background-color: #0b0b0c; border-radius: 16px; overflow: hidden; font-family: 'Segoe UI', Arial, sans-serif; text-align: left; border: 1px solid #222; margin: 0 auto;">
        <tr>
          <td style="background: linear-gradient(135deg, #0b0b0c 0%, #2a1609 100%); background-color: #141415; padding: 32px 28px 20px;">
            <h1 style="font-size: 22px; margin: 0 0 4px; color: #ffffff;">🔑 Admin Password Reset</h1>
            <p style="font-size: 13px; color: #71717a; margin: 0;">MakeOnward — Studio CMS</p>
          </td>
        </tr>
        <tr>
          <td style="padding: 28px; background-color: #0b0b0c;">
            <p style="color: #ffffff; font-size: 15px; line-height: 1.6; margin-top: 0;">Hi ${safe.name},</p>
            <p style="color: #d4d4d8; font-size: 15px; line-height: 1.6;">A request was received to reset the password for your MakeOnward CMS administrator account (<strong>${safe.email}</strong>).</p>
            <p style="color: #d4d4d8; font-size: 15px; line-height: 1.6;">Use the following temporary credentials to sign in:</p>
            
            <div style="margin: 24px 0; padding: 18px 20px; background-color: #161619; border: 1px solid #333338; border-radius: 12px; text-align: center;">
              <div style="color: #a1a1aa; font-size: 12px; text-transform: uppercase; letter-spacing: 0.1em; margin-bottom: 8px;">Temporary Password</div>
              <div style="color: #ff8a33; font-family: Consolas, 'Courier New', monospace; font-size: 22px; font-weight: bold; letter-spacing: 2px;">${safe.temporaryPassword}</div>
            </div>

            <div style="margin-top: 24px; text-align: center;">
              <a href="${safe.resetUrl}" style="display: inline-block; background-color: #ff8a33; color: #000000; font-weight: 600; font-size: 14px; text-decoration: none; padding: 12px 28px; border-radius: 8px; letter-spacing: 0.05em;">SIGN IN TO CMS &rarr;</a>
            </div>

            <div style="margin-top: 28px; padding: 14px 16px; background-color: #121214; border-left: 3px solid #ff8a33; border-radius: 4px;">
              <p style="color: #a1a1aa; font-size: 13px; line-height: 1.5; margin: 0;">
                <strong>Security Notice:</strong> Upon logging in with this temporary password, the CMS will immediately ask you to set a new password of your choice. If you did not request this reset, please notify your system administrator immediately.
              </p>
            </div>
          </td>
        </tr>
        <tr>
          <td style="padding: 16px 28px; border-top: 1px solid #2a2928; text-align: center; background-color: #0b0b0c;">
            <p style="font-size: 11px; color: #52525b; margin: 0;">&copy; MakeOnward &bull; CMS Security System</p>
          </td>
        </tr>
      </table>
    </td>
  </tr>
</table>
    `,
  };

  try {
    const info = await transporter.sendMail(mailOptions);
    console.log(`📧 Password reset email sent to ${email} (ID: ${info.messageId})`);
    return { sent: true, messageId: info.messageId };
  } catch (err) {
    console.error("Password reset email send failed:", err.message);
    return { sent: false, reason: err.message };
  }
};
