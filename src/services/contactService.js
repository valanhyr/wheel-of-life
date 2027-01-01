export const CONTACT_ERROR_MESSAGE = "No se ha podido enviar el mensaje. Inténtalo de nuevo más tarde.";

const DEFAULT_ENDPOINT = "/api/v1/contacto";
const ENV_CONTACT_ENDPOINT = typeof import.meta.env !== "undefined" && import.meta.env.VITE_CONTACT_API_URL
  ? import.meta.env.VITE_CONTACT_API_URL
  : null;

function validateEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function validateContactData(data) {
  const errors = [];
  if (!data.name || data.name.trim().length < 2) errors.push("name");
  if (!validateEmail(data.email)) errors.push("email");
  if (!data.subject || data.subject.trim().length < 3) errors.push("subject");
  if (!data.message || data.message.trim().length < 10) errors.push("message");
  if (!data.acceptPrivacy) errors.push("acceptPrivacy");
  return errors;
}

export function isContactDataValid(data) {
  return validateContactData(data).length === 0;
}

export function getContactValidationErrors(data) {
  return validateContactData(data);
}

/** Error apto para mostrar: el código de estado va aparte y el cuerpo de la respuesta no se conserva. */
function contactError(status) {
  const error = new Error(CONTACT_ERROR_MESSAGE);
  if (status !== undefined) error.status = status;
  return error;
}

export async function sendContactMessage(data, { fetchImpl = fetch, endpoint = ENV_CONTACT_ENDPOINT || DEFAULT_ENDPOINT } = {}) {
  const errors = validateContactData(data);
  if (errors.length > 0) {
    throw new Error(`Datos incompletos: ${errors.join(", ")}`);
  }

  let response;
  try {
    response = await fetchImpl(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: data.name.trim(),
        email: data.email.trim(),
        subject: data.subject.trim(),
        message: data.message.trim(),
      }),
    });
  } catch {
    throw contactError();
  }
  if (!response.ok) throw contactError(response.status);

  const result = await response.json().catch(() => { throw contactError(response.status); });
  return { ok: result.ok !== false, message: result.message || "Mensaje enviado correctamente" };
}
