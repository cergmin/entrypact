import { passwordRules, satisfiesRule } from '@common/registration-password';

import type { ClientMessages } from '@frontend/i18n';

function fieldError(input: HTMLInputElement, t: ClientMessages) {
  const { value, name, autocomplete } = input;
  if (autocomplete === 'new-password') {
    const list = document.getElementById('passwordRules')!;
    let missing = 0;
    for (const rule of passwordRules) {
      const row = list.querySelector<HTMLElement>(`[data-rule="${rule.id}"]`)!;
      const met = satisfiesRule(rule, value);
      if (!met) missing++;
      if (met !== row.hasAttribute('data-met')) {
        row.toggleAttribute('data-met', met);
        row.querySelector('[data-status]')!.textContent = ' — ' + (met ? t.met : t.required);
      }
    }
    return missing ? t.requirements : '';
  }
  if (!(name === 'password' ? value : value.trim())) {
    if (!input.required) return '';
    return t.missing;
  }
  if (input.type === 'email' && (input.validity.typeMismatch || !/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(value))) {
    return t.invalidEmail;
  }
  if (autocomplete === 'one-time-code' && !/^[0-9]{6}$/.test(value)) return t.invalidOtp;
  if (input.maxLength > 0 && value.length > input.maxLength) return t.tooLong.replace('{max}', input.maxLength.toLocaleString(document.documentElement.lang));
  return '';
}

function visibleControl(input: HTMLInputElement) {
  return input.type === 'hidden' ? input.closest('.choice')!.querySelector<HTMLButtonElement>('.choice__trigger')! : input;
}

export function setFieldError(input: HTMLInputElement, message: string) {
  const error = document.getElementById(`${input.id}-error`)!;
  if (error.textContent !== message) error.textContent = message;
  const control = visibleControl(input);
  const ids = input.autocomplete === 'new-password' ? ['passwordRules'] : [];
  if (message) {
    control.setAttribute('aria-invalid', 'true');
    ids.unshift(error.id);
  }
  else control.removeAttribute('aria-invalid');
  if (ids.length) control.setAttribute('aria-describedby', ids.join(' '));
  else control.removeAttribute('aria-describedby');
  return !message;
}

export function enhanceForms(t: ClientMessages) {
  for (const form of document.querySelectorAll<HTMLFormElement>('form.form[method=post]')) {
    form.noValidate = true;
    const inputs = form.querySelectorAll<HTMLInputElement>('.field input, [data-choice-input]');
    for (const input of inputs) {
      const update = () => {
        if (input.autocomplete === 'new-password') fieldError(input, t);
        if (!visibleControl(input).hasAttribute('aria-invalid')) return;
        // Keep the autofill anchor still when the first edit clears a wrapping error.
        if (input.autocomplete.split(' ').includes('username')) {
          const field = input.closest<HTMLElement>('.field')!;
          field.style.minHeight = field.getBoundingClientRect().height + 'px';
        }
        setFieldError(input, '');
      };
      input.addEventListener(input.hasAttribute('data-choice-input') ? 'change' : 'input', update);
      update();
    }
    form.addEventListener('submit', (event) => {
      let first: HTMLInputElement | undefined;
      for (const input of inputs) {
        if (input.autocomplete.split(' ').includes('username')) input.closest<HTMLElement>('.field')!.style.removeProperty('min-height');
        if (!input.matches(':disabled') && !setFieldError(input, fieldError(input, t))) first ??= input;
      }
      if (first) {
        event.preventDefault();
        if (!form.hasAttribute('data-sign-in') || first.name !== 'email') visibleControl(first).focus();
      }
    });
  }
}
