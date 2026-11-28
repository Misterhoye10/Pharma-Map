import { api } from '../api/client.js';
import { html, render } from '../utils/html.js';
import { signIn } from '../utils/session.js';
import { pageTitle } from '../components/ui.js';
import { field, formMessage, onSubmit } from '../components/form.js';

export function loginPage(el) {
  render(el, html`
    <div class="mx-auto max-w-sm">
      ${pageTitle('Sign in', 'For facility staff')}
      <form class="card space-y-4">
        ${field('email', 'Email', { type: 'email', autocomplete: 'username' })}
        ${field('password', 'Password', { type: 'password', autocomplete: 'current-password' })}
        <button type="submit" class="btn w-full">Sign in</button>
        ${formMessage()}
      </form>
      ${import.meta.env.VITE_USE_MOCKS !== 'false' && html`
        <p class="mt-4 text-sm text-slate-600">Demo accounts: stock@demo.test, procurement@demo.test,
          manager@demo.test or provider@demo.test. Password: demo1234</p>`}
    </div>`);

  onSubmit(el.querySelector('form'), async (values) => {
    signIn(await api.login(values));
    location.hash = '/dashboard';
  });
}
