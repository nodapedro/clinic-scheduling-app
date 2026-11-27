import { Component, DestroyRef, ElementRef, computed, effect, inject, signal, untracked } from '@angular/core';
import { AbstractControl, FormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { normalizeApiError, validationMessage } from '../../core/api/api-error';
import { authenticatedDestination, safeReturnPath } from '../../core/guards/access-navigation';
import { SessionStore } from '../../core/session/session-store';
import { BackLink } from '../../shared/components/back-link/back-link';
import { Button } from '../../shared/components/button/button';
import { FieldControl, FormField } from '../../shared/components/form-field/form-field';
import { IconButton } from '../../shared/components/icon-button/icon-button';
import { Toast, ToastService } from '../../shared/components/toast/toast';

type FieldName = 'fullName' | 'email' | 'phone' | 'password' | 'confirmPassword';
interface AuthField { name: FieldName; label: string; type: string; autocomplete: string; hint?: string; }
const emailField: AuthField = { name: 'email', label: 'E-mail', type: 'email', autocomplete: 'email' };
const loginPassword: AuthField = { name: 'password', label: 'Senha', type: 'password', autocomplete: 'current-password' };
const registerFields: readonly AuthField[] = [
  { name: 'fullName', label: 'Nome completo', type: 'text', autocomplete: 'name' }, emailField,
  { name: 'phone', label: 'Telefone', type: 'tel', autocomplete: 'tel' },
  { ...loginPassword, autocomplete: 'new-password', hint: 'Utilize pelo menos 15 caracteres.' },
  { name: 'confirmPassword', label: 'Confirmar senha', type: 'password', autocomplete: 'new-password' },
];
function nameValidator(control: AbstractControl): ValidationErrors | null {
  const length = String(control.value).trim().length;
  return length >= 2 && length <= 120 ? null : { nameLength: true };
}
function phoneValidator(control: AbstractControl): ValidationErrors | null {
  // Allow conventional phone punctuation, preserving the backend's normalization rules.
  const normalized = String(control.value).trim().replace(/[\s().-]/g, '');
  return /^\+?\d{10,15}$/.test(normalized) ? null : { phone: true };
}

@Component({
  selector: 'app-auth-page',
  imports: [ReactiveFormsModule, RouterLink, BackLink, Button, FieldControl, FormField, IconButton, Toast],
  templateUrl: './auth-page.html',
  styleUrl: './auth-page.scss',
})
export class AuthPage {
  private readonly router = inject(Router);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly destroyRef = inject(DestroyRef);
  private readonly toast = inject(ToastService);
  readonly session = inject(SessionStore);
  private readonly route = inject(ActivatedRoute);
  readonly registering = this.route.snapshot.data['mode'] === 'register';
  get returnParams(): { returnUrl: string } | null {
    const target = safeReturnPath(this.route.snapshot.queryParamMap.get('returnUrl'));
    return target ? { returnUrl: target } : null;
  }
  readonly fields = this.registering ? registerFields : [emailField, loginPassword];
  readonly error = signal('');
  private readonly serverErrors = signal<Partial<Record<FieldName, string>>>({});
  readonly revealed = signal<Partial<Record<FieldName, boolean>>>({});
  readonly expired = computed(() => {
    const state = this.session.state();
    return state.status === 'anonymous' && state.reason === 'expired';
  });
  readonly pending = computed(() => this.session.operation() === (this.registering ? 'register' : 'login'));
  readonly form = inject(FormBuilder).nonNullable.group({
    fullName: ['', this.registering ? [Validators.required, nameValidator] : []],
    email: ['', [Validators.required, Validators.email, Validators.maxLength(255)]],
    phone: ['', this.registering ? [Validators.required, phoneValidator] : []],
    password: ['', [Validators.required, Validators.maxLength(128), ...(this.registering ? [Validators.minLength(15)] : [])]],
    confirmPassword: ['', this.registering ? [Validators.required] : []],
  }, { validators: control => this.registering && control.get('password')?.value !== control.get('confirmPassword')?.value ? { mismatch: true } : null });

  constructor() {
    // Login and successful session recovery share the same role-safe destination.
    effect(() => {
      const user = this.session.user();
      if (user && !this.session.busy()) {
        untracked(() => {
          void this.router.navigateByUrl(authenticatedDestination(user.role, this.returnParams?.returnUrl), { replaceUrl: true });
        });
      }
    });
  }

  fieldError(name: FieldName): string {
    const server = this.serverErrors()[name];
    if (server) return server;
    const control = this.form.controls[name];
    if (!control.touched) return '';
    if (control.hasError('required')) return ({fullName:'Informe seu nome.',email:'Informe seu e-mail.',phone:'Informe seu telefone.',password:'Informe sua senha.',confirmPassword:'Confirme sua senha.'})[name];
    if (control.hasError('email')) return 'Informe um e-mail válido.';
    if (control.hasError('nameLength')) return 'Informe um nome de 2 a 120 caracteres.';
    if (control.hasError('phone')) return 'Informe um telefone com 10 a 15 dígitos.';
    if (control.hasError('minlength')) return 'Utilize pelo menos 15 caracteres.';
    if (control.hasError('maxlength')) return 'O tamanho máximo foi excedido.';
    if (name === 'confirmPassword' && this.form.hasError('mismatch')) return 'As senhas não coincidem.';
    return '';
  }

  clearError(name: FieldName): void {
    this.serverErrors.update(errors => ({ ...errors, [name]: undefined }));
    this.error.set('');
  }

  togglePassword(name: FieldName): void {
    this.revealed.update(values => ({ ...values, [name]: !values[name] }));
  }

  async retrySession(): Promise<void> {
    this.error.set('');
    await this.session.restore();
  }

  private focusInvalid(): void {
    const field = this.fields.find(item => !!this.fieldError(item.name));
    if (field) this.host.nativeElement.querySelector<HTMLElement>(`#auth-${field.name}`)?.focus();
  }

  async submit(): Promise<void> {
    if (this.session.busy() || this.session.state().status !== 'anonymous') return;
    this.form.markAllAsTouched();
    this.error.set('');
    this.serverErrors.set({});
    if (this.form.invalid) { this.focusInvalid(); return; }
    const { fullName, email, phone, password } = this.form.getRawValue();
    try {
      if (this.registering) {
        await this.session.register({ fullName: fullName.trim(), email: email.trim().toLowerCase(), phone: phone.trim(), password });
        if (this.destroyRef.destroyed) return;
        this.toast.show('Conta criada com sucesso. Entre para continuar.', 'success');
        await this.router.navigate(['/login'], { queryParams: this.returnParams, replaceUrl: true });
      } else {
        await this.session.login({ email: email.trim().toLowerCase(), password });
        // The authentication effect handles navigation, including restored sessions.
      }
    } catch (cause) {
      if (this.destroyRef.destroyed) return;
      const error = normalizeApiError(cause);
      const errors: Partial<Record<FieldName, string>> = {};
      for (const field of this.fields) {
        const detail = error.details.find(detail => detail.field === field.name);
        if (detail) errors[field.name] = validationMessage(detail.code);
      }
      if (this.registering && error.code === 'EMAIL_ALREADY_EXISTS') errors.email = error.message;
      this.serverErrors.set(errors);
      this.focusInvalid();
      if (!Object.keys(errors).length || error.details.some(detail => !this.fields.some(field => field.name === detail.field))) this.error.set(error.message);
    }
  }
}
