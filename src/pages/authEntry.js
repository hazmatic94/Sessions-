import { renderSessionsButton } from "/ds/src/components/button/button.js";
import { renderSessionsInput } from "/ds/src/components/input/input.js";
import { renderSessionsLogo } from "/ds/src/components/navigation/logo.js";
import { resetAccountForAuth } from "/src/data/account.js";
import { normalizeSignupEmail, rememberBusiness, startShopSignup } from "/src/data/signup.js";
import { routeAfterVerified } from "/src/data/supabaseAuth.js";
import {
  authUser,
  currentBusiness,
  loadPendingEmail,
  normalizeEmailCode,
  saveAuthSession,
  savePendingEmail,
  sendEmailCode,
  sessionFromRedirectHash,
  signInWithGoogle,
  verifyEmailCode,
} from "/src/data/supabaseAuth.js";

const GOOGLE_ICON = `<svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><path fill="#4285F4" d="M17.64 9.2c0-.64-.06-1.25-.16-1.84H9v3.48h4.84a4.14 4.14 0 0 1-1.8 2.71v2.26h2.91c1.7-1.57 2.69-3.88 2.69-6.61Z"/><path fill="#34A853" d="M9 18c2.43 0 4.47-.8 5.96-2.18l-2.91-2.26c-.81.54-1.84.86-3.05.86-2.34 0-4.32-1.58-5.03-3.71H.96v2.33A9 9 0 0 0 9 18Z"/><path fill="#FBBC05" d="M3.97 10.71A5.41 5.41 0 0 1 3.68 9c0-.59.1-1.17.29-1.71V4.96H.96A9 9 0 0 0 0 9c0 1.45.35 2.82.96 4.04l3.01-2.33Z"/><path fill="#EA4335" d="M9 3.58c1.32 0 2.5.45 3.44 1.35l2.58-2.59C13.46.89 11.43 0 9 0A9 9 0 0 0 .96 4.96l3.01 2.33C4.68 5.16 6.66 3.58 9 3.58Z"/></svg>`;

function googleAuthButton() {
  return `<button type="button" class="sessions-button sessions-button--secondary sessions-button--full-width auth-social" data-auth-google>${GOOGLE_ICON}<span class="sessions-button__label">Continue with Google</span></button>`;
}

export function renderAuthEntry() {
  const email = renderSessionsInput({
    id: "auth-email",
    name: "email",
    type: "email",
    label: "Email",
    placeholder: "Enter email here",
    fullWidth: true,
    ariaLabel: "Email",
  });
  const continueButton = renderSessionsButton({
    variant: "primary",
    label: "Continue",
    fullWidth: true,
    type: "submit",
  });
  const code = renderSessionsInput({
    id: "auth-code",
    name: "code",
    type: "text",
    label: "Verification code",
    placeholder: "Enter 6 digit code",
    fullWidth: true,
    ariaLabel: "Verification code",
  }).replace("<input ", '<input inputmode="numeric" autocomplete="one-time-code" maxlength="6" ');
  const verifyButton = renderSessionsButton({
    variant: "primary",
    label: "Continue",
    fullWidth: true,
    type: "submit",
  });

  const logo = renderSessionsLogo({ ariaLabel: "Sessions" }).replace(
    /^<a\b[^>]*>/,
    '<div class="sessions-logo">',
  ).replace("</a>", "</div>");

  return `<main class="auth-screen"><section class="auth-panel"><form class="auth-form" data-auth-form novalidate><div class="auth-form__intro"><h1 class="auth-form__title">Sessions for Barbers</h1><p class="auth-form__lead" data-auth-lead>Create an account or log in to manage your business</p></div><div data-auth-email-step>${email}<p class="auth-form__note">We'll send you a verification code. Standard rates may apply.</p>${continueButton}</div><div data-auth-code-step hidden><div class="auth-form__intro"><h1 class="auth-form__title">Check your email</h1><p class="auth-form__lead">Enter the 6-digit code we sent to</p><button type="button" class="auth-code__email" data-auth-back><span data-auth-code-email></span></button></div>${code}<p class="auth-form__note">*We'll send you a verification code. Standard rates may apply.</p>${verifyButton}</div><div class="auth-or" role="separator"><span>OR</span></div><div class="auth-socials">${googleAuthButton()}</div><div class="auth-customer"><p>Are you a customer looking to book an appointment?</p><button type="button" class="auth-customer__link" data-auth-customer>Book as a customer</button><button type="button" class="auth-customer__link auth-code__resend" data-auth-resend>Didn't receive a code? Resend</button></div><p class="auth-legal">This site is protected by reCAPTCHA.<br>Google Privacy Policy and Terms of Service apply</p></form></section><aside class="auth-hero"><div class="auth-hero__mark">${logo}<p class="auth-hero__tag">Book your next session</p></div></aside></main>`;
}

export function setAuthInputError(id, message) {
  const field = document.getElementById(id);
  const label = field?.closest(".sessions-input");
  if (!label) return;
  label.classList.toggle("sessions-input--error", Boolean(message));
  if (message) field.setAttribute("aria-invalid", "true");
  else field.removeAttribute("aria-invalid");
  let note = label.querySelector(".sessions-input__message");
  if (!message) {
    note?.remove();
    return;
  }
  if (!note) {
    note = document.createElement("span");
    note.className = "sessions-input__message";
    note.id = `${id}-message`;
    note.setAttribute("role", "alert");
    label.append(note);
    field.setAttribute("aria-describedby", note.id);
  }
  note.textContent = message;
}

function showCodeStep(form, email) {
  form.dataset.authMode = "code";
  form.querySelector("[data-auth-email-step]").hidden = true;
  form.querySelector("[data-auth-code-step]").hidden = false;
  const sentTo = form.querySelector("[data-auth-code-email]");
  if (sentTo) sentTo.textContent = email;
}

function showEmailStep(form) {
  form.dataset.authMode = "email";
  form.querySelector("[data-auth-email-step]").hidden = false;
  form.querySelector("[data-auth-code-step]").hidden = true;
  const lead = form.querySelector("[data-auth-lead]");
  if (lead) lead.textContent = "Create an account or log in to manage your business";
}

async function enterApp(email) {
  const business = await currentBusiness();
  if (routeAfterVerified(business) === "/") {
    rememberBusiness(business, email);
    await import("/src/data/ownerProfile.js").then(({ hydrateSignedInAccount }) => hydrateSignedInAccount());
    location.assign("/");
    return;
  }
  resetAccountForAuth(email);
  startShopSignup(email);
  location.assign("/signup/shop");
}

export function bindAuthEntry(root) {
  const form = root.querySelector("[data-auth-form]");
  if (!form) return;
  root.querySelector("[data-auth-google]")?.addEventListener("click", () => {
    setAuthInputError("auth-email", "");
    signInWithGoogle();
  });

  root.querySelector("[data-auth-customer]")?.addEventListener("click", () => {
    const slug = window.prompt("Enter your barber’s booking link slug (example: june-cuts)");
    if (!slug) return;
    location.assign(`/book/${encodeURIComponent(String(slug).trim().toLowerCase())}`);
  });
  let pendingEmail = loadPendingEmail();

  const redirect = sessionFromRedirectHash(location.hash);
  if (redirect) {
    saveAuthSession(redirect);
    const signedInEmail = pendingEmail;
    if (signedInEmail) resetAccountForAuth(signedInEmail);
    history.replaceState({}, "", location.pathname);
    authUser()
      .then((user) => enterApp(user.email || signedInEmail))
      .catch((error) => setAuthInputError("auth-email", error instanceof Error ? error.message : "Sign in again"));
  } else if (pendingEmail || new URLSearchParams(location.search).get("step") === "code") {
    showCodeStep(form, pendingEmail || "you@outlook.com");
  }

  form.querySelector("[data-auth-back]")?.addEventListener("click", () => {
    pendingEmail = "";
    savePendingEmail("");
    setAuthInputError("auth-code", "");
    showEmailStep(form);
  });

  form.querySelector("[data-auth-resend]")?.addEventListener("click", async () => {
    setAuthInputError("auth-code", "");
    try {
      await sendEmailCode(pendingEmail);
    } catch (error) {
      setAuthInputError("auth-code", error instanceof Error ? error.message : "Could not resend the code");
    }
  });

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const submit = form.querySelector("[data-auth-code-step]:not([hidden]) button[type='submit'], [data-auth-email-step]:not([hidden]) button[type='submit']");
    if (submit) submit.disabled = true;
    try {
      if (form.dataset.authMode === "code") {
        setAuthInputError("auth-code", "");
        const code = normalizeEmailCode(form.querySelector("#auth-code")?.value);
        if (!code) throw new Error("Enter the 6-digit code");
        const session = await verifyEmailCode(pendingEmail, code);
        savePendingEmail("");
        resetAccountForAuth(session.email || pendingEmail);
        await enterApp(session.email || pendingEmail);
        return;
      }
      setAuthInputError("auth-email", "");
      const email = form.querySelector("#auth-email")?.value;
      const normalized = normalizeSignupEmail(email);
      if (!normalized) throw new Error("Enter a valid email");
      await sendEmailCode(normalized);
      pendingEmail = normalized;
      savePendingEmail(normalized);
      showCodeStep(form, normalized);
    } catch (error) {
      const id = form.dataset.authMode === "code" ? "auth-code" : "auth-email";
      setAuthInputError(id, error instanceof Error ? error.message : "Try again");
    } finally {
      if (submit) submit.disabled = false;
    }
  });
}
