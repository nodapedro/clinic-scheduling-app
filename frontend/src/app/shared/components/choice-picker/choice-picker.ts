import { Component, ElementRef, computed, inject, input, output, signal, viewChild } from '@angular/core';
import { Button } from '../button/button';
import { UiIcon } from '../ui-icon/ui-icon';
@Component({ selector:'app-choice-picker', imports:[Button,UiIcon], template:`<div class="choice" (keydown.escape)="dismiss($event)" (focusout)="focusOut($event)"><button #trigger appButton variant="secondary" type="button" class="trigger" [disabled]="disabled()" [attr.aria-expanded]="open()" [attr.aria-label]="label()+': '+display()" (click)="toggle()"><span><small>{{ label() }}</small><span>{{ display() }}</span></span><app-ui-icon name="down" /></button>@if(open()){<div class="options" role="group" [attr.aria-label]="label()">@if(loading()){<p class="loading" role="status">Carregando opções…</p>}@else{@for(option of options();track option.value){<button appButton type="button" size="compact" [variant]="value()===option.value?'primary':'secondary'" [attr.aria-pressed]="value()===option.value" (click)="choose(option.value)"><span>{{option.label}}</span>@if(value()===option.value){<app-ui-icon name="check" />}</button>}}</div>}</div>`, styleUrl:'./choice-picker.scss', host:{'(document:click)':'outside($event)'} })
export class ChoicePicker {
  readonly label=input.required<string>(); readonly options=input.required<readonly {value:string;label:string}[]>(); readonly value=input(''); readonly placeholder=input('Selecionar'); readonly disabled=input(false); readonly loading=input(false); readonly opened=output<void>(); readonly valueChange=output<string>(); readonly open=signal(false);
  readonly display=computed(()=>this.options().find(o=>o.value===this.value())?.label ?? this.placeholder());
  private readonly host=inject(ElementRef<HTMLElement>); private readonly trigger=viewChild<ElementRef<HTMLButtonElement>>('trigger');
  toggle():void { if(this.open()){this.close();return;} this.open.set(true); this.opened.emit(); }
  choose(value:string):void { if(this.disabled() || this.loading())return; this.valueChange.emit(value); this.close(true); }
  close(focus=false):void { this.open.set(false); if(focus)this.trigger()?.nativeElement.focus(); }
  dismiss(event:Event):void { if(this.open()){event.preventDefault();event.stopPropagation();this.close(true);} }
  outside(event:MouseEvent):void { if(event.target instanceof Node && !this.host.nativeElement.contains(event.target))this.close(); }
  focusOut(event:FocusEvent):void { if(event.relatedTarget instanceof Node && !this.host.nativeElement.contains(event.relatedTarget))this.close(); }
}
