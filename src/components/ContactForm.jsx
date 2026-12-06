import React, { useState, useCallback } from "react";
import {
  isContactDataValid,
  getContactValidationErrors,
  sendContactMessage,
} from "../services/contactService";

export function ContactForm() {
  const [form, setForm] = useState({ name: "", email: "", subject: "", message: "", acceptPrivacy: false });
  const [errors, setErrors] = useState({});
  const [status, setStatus] = useState("idle"); // idle | sending | success | error
  const [serverMessage, setServerMessage] = useState("");

  const isValid = isContactDataValid(form);

  const handleChange = useCallback((e) => {
    const { name, value, type, checked } = e.target;
    const next = { ...form, [name]: type === "checkbox" ? checked : value };
    setForm(next);
    // Limpiar error del campo al editarlo
    if (errors[name]) {
      setErrors((prev) => { const n = { ...prev }; delete n[name]; return n; });
    }
  }, [form, errors]);

  const handleSubmit = useCallback(async (e) => {
    e.preventDefault();
    const validationErrors = getContactValidationErrors(form);
    if (validationErrors.length > 0) {
      const next = {};
      validationErrors.forEach((field) => { next[field] = true; });
      setErrors(next);
      setStatus("error");
      setServerMessage("Por favor, completa todos los campos correctamente.");
      return;
    }

    setStatus("sending");
    setServerMessage("");
    try {
      const result = await sendContactMessage(form);
      setStatus("success");
      setServerMessage(result.message || "Mensaje enviado correctamente.");
      setForm({ name: "", email: "", subject: "", message: "", acceptPrivacy: false });
    } catch (err) {
      setStatus("error");
      setServerMessage(err.message || "Ha ocurrido un error al enviar el mensaje. Inténtalo de nuevo.");
    }
  }, [form]);

  return (
    <article className="ui-section contact-form">
      {status === "success" && (
        <div className="contact-form__message contact-form__message--success" role="status" aria-live="polite">
          {serverMessage}
        </div>
      )}
      {status === "error" && serverMessage && (
        <div className="contact-form__message contact-form__message--error" role="alert" aria-live="assertive">
          {serverMessage}
        </div>
      )}
      <form onSubmit={handleSubmit} noValidate>
        <div className="contact-form__field">
          <label htmlFor="name">Nombre <span className="contact-form__required" aria-hidden="true">*</span></label>
          <input id="name" name="name" type="text" value={form.name} onChange={handleChange} required={errors.name ? undefined : false} aria-invalid={errors.name ? "true" : "false"} aria-required="true" />
          {errors.name && <span className="contact-form__error">Este campo es obligatorio.</span>}
        </div>
        <div className="contact-form__field">
          <label htmlFor="email">Correo electrónico <span className="contact-form__required" aria-hidden="true">*</span></label>
          <input id="email" name="email" type="email" value={form.email} onChange={handleChange} required={errors.email ? undefined : false} aria-invalid={errors.email ? "true" : "false"} aria-required="true" />
          {errors.email && <span className="contact-form__error">Introduce un correo válido.</span>}
        </div>
        <div className="contact-form__field">
          <label htmlFor="subject">Asunto <span className="contact-form__required" aria-hidden="true">*</span></label>
          <input id="subject" name="subject" type="text" value={form.subject} onChange={handleChange} required={errors.subject ? undefined : false} aria-invalid={errors.subject ? "true" : "false"} aria-required="true" />
          {errors.subject && <span className="contact-form__error">Este campo es obligatorio.</span>}
        </div>
        <div className="contact-form__field">
          <label htmlFor="message">Mensaje <span className="contact-form__required" aria-hidden="true">*</span></label>
          <textarea id="message" name="message" value={form.message} onChange={handleChange} required={errors.message ? undefined : false} aria-invalid={errors.message ? "true" : "false"} aria-required="true" rows="5" />
          {errors.message && <span className="contact-form__error">Escribe un mensaje de al menos 10 caracteres.</span>}
        </div>
        <div className="contact-form__field contact-form__field--checkbox">
          <input id="acceptPrivacy" name="acceptPrivacy" type="checkbox" checked={form.acceptPrivacy} onChange={handleChange} required={errors.acceptPrivacy ? undefined : false} />
          <label htmlFor="acceptPrivacy">He leído y acepto la <a href="/privacidad">política de privacidad</a> <span className="contact-form__required" aria-hidden="true">*</span></label>
          {errors.acceptPrivacy && <span className="contact-form__error">Debes aceptar la política de privacidad.</span>}
        </div>
        <button type="submit" className="ui-button ui-button--primary" disabled={status === "sending" || !isValid} aria-disabled={!isValid && status !== "sending" ? "true" : undefined}>
          {status === "sending" ? "Enviando…" : "Enviar mensaje"}
        </button>
      </form>
    </article>
  );
}
