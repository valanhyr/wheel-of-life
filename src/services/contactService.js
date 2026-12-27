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

export async function sendContactMessage(data, { fetchImpl = fetch, endpoint = ENV_CONTACT_ENDPOINT || DEFAULT_ENDPOINT } = {}) {
  const errors = validateContactData(data);
  if (errors.length > 0) {
    throw new Error(`Datos incompletos: ${errors.join(", ")}`);
  }

  const response = await fetchImpl(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      name: data.name.trim(),
      email: data.email.trim(),
      subject: data.subject.trim(),
      message: data.message.trim(),
    }),
  });

  if (!response.ok) {
    const body = await response.text();
    throw new Error(`Error del servidor (${response.status}): ${body}`);
  }

  const result = await response.json();
  return { ok: result.ok !== false, message: result.message || "Mensaje enviado correctamente" };
}
