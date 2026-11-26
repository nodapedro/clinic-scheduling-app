import { Component, inject } from '@angular/core';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { Button } from '../../shared/components/button/button';
import { IconButton } from '../../shared/components/icon-button/icon-button';
import { FieldControl, FormField } from '../../shared/components/form-field/form-field';
import { ActionCard } from '../../shared/components/card/action-card';
import { Card } from '../../shared/components/card/card';
import { StatusBadge } from '../../shared/components/status-badge/status-badge';
import { Dialog } from '../../shared/components/dialog/dialog';
import { Tab, Tabs } from '../../shared/components/tabs/tabs';
import { Toast, ToastService } from '../../shared/components/toast/toast';
import { EmptyState } from '../../shared/components/empty-state/empty-state';
import { LoadingIndicator } from '../../shared/components/loading-indicator/loading-indicator';
@Component({ selector: 'app-component-playground', imports: [ReactiveFormsModule, Button, IconButton, FieldControl, FormField, Card, ActionCard, StatusBadge, Dialog, Tab, Tabs, Toast, EmptyState, LoadingIndicator], templateUrl: './component-playground.html', styleUrl: './component-playground.scss' })
export class ComponentPlayground {
  readonly toast = inject(ToastService);
  readonly email = new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.email] });
  get emailError(): string { return this.email.touched && this.email.invalid ? 'Informe um e-mail válido.' : ''; }
}
