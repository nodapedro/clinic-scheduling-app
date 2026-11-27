import { HttpErrorResponse } from '@angular/common/http';
import type { ValidationDetail } from './api-contracts';

const messages: Readonly<Record<string, string>> = {
  VALIDATION_ERROR: 'Confira os dados informados e tente novamente.',
  INVALID_JSON: 'Não foi possível enviar os dados.',
  INVALID_REQUEST: 'Solicitação inválida.',
  INVALID_CREDENTIALS: 'E-mail ou senha incorretos.',
  UNAUTHORIZED: 'Entre na sua conta para continuar.',
  SESSION_EXPIRED: 'Sua sessão expirou. Entre novamente.',
  FORBIDDEN: 'Você não tem permissão para realizar esta ação.',
  INVALID_CSRF_TOKEN: 'A validação de segurança expirou. Confira os dados e tente novamente.',
  ROUTE_NOT_FOUND: 'Recurso não encontrado.',
  SERVICE_NOT_FOUND: 'Serviço não encontrado ou indisponível.',
  BUSINESS_HOURS_NOT_FOUND: 'Horário de expediente não encontrado.',
  BLOCKED_PERIOD_NOT_FOUND: 'Período bloqueado não encontrado.',
  APPOINTMENT_NOT_FOUND: 'Agendamento não encontrado.',
  BUSINESS_HOURS_CONFLICT: 'Este horário se sobrepõe a outro período de expediente.',
  EMAIL_ALREADY_EXISTS: 'Já existe uma conta com este e-mail.',
  DUPLICATE_RESOURCE: 'Este registro já existe.',
  APPOINTMENT_LIMIT_REACHED: 'Você atingiu o limite de agendamentos futuros ativos. Consulte seus agendamentos e libere um horário antes de solicitar outro.',
  APPOINTMENT_CONFLICT: 'Este horário não está mais disponível. Escolha outro horário.',
  INVALID_APPOINTMENT_STATUS_TRANSITION: 'Não é possível alterar o status deste agendamento.',
  APPOINTMENT_CANCELLATION_NOT_ALLOWED: 'Este agendamento não pode mais ser cancelado.',
  APPOINTMENT_ALREADY_ENDED: 'O horário deste agendamento já terminou.',
  APPOINTMENT_NOT_ENDED: 'O atendimento ainda não terminou.',
  PAYLOAD_TOO_LARGE: 'Os dados enviados excedem o tamanho permitido.',
  UNSUPPORTED_ENCODING: 'Formato de envio não suportado.',
  RATE_LIMIT_EXCEEDED: 'Muitas solicitações. Aguarde um pouco antes de tentar novamente.',
  AUTH_RATE_LIMIT_EXCEEDED: 'Muitas tentativas de acesso. Aguarde antes de tentar novamente.',
  CSRF_RATE_LIMIT_EXCEEDED: 'Muitas solicitações de segurança. Aguarde antes de tentar novamente.',
  INTERNAL_SERVER_ERROR: 'Ocorreu um erro no servidor. Tente novamente mais tarde.',
  NETWORK_ERROR: 'Não foi possível conectar ao servidor. Verifique sua conexão.',
  SERVICE_UNAVAILABLE: 'O serviço está temporariamente indisponível. Tente novamente mais tarde.',
  INVALID_RESPONSE: 'Não foi possível interpretar a resposta do servidor.',
  SESSION_OPERATION_IN_PROGRESS: 'Aguarde a operação atual antes de continuar.',
  SESSION_CHANGED: 'A sessão mudou. Confira os dados e tente novamente.',
  UNKNOWN_ERROR: 'Não foi possível concluir a solicitação. Tente novamente.',
};

const fieldMessages: Readonly<Record<string, string>> = {
  INVALID_EMAIL: 'Informe um e-mail válido.',
  INVALID_PHONE: 'Informe um telefone válido.',
  NAME_TOO_SHORT: 'Informe um nome mais longo.',
  NAME_TOO_LONG: 'O nome excede o tamanho permitido.',
  PASSWORD_TOO_SHORT: 'A senha deve ter pelo menos 15 caracteres.',
  PASSWORD_TOO_LONG: 'A senha excede o tamanho permitido.',
  DESCRIPTION_TOO_LONG: 'A descrição excede o tamanho permitido.',
  INVALID_DURATION: 'Informe uma duração válida.',
  INVALID_PRICE: 'Informe um valor válido.',
  INVALID_UUID: 'Identificador inválido.',
  EMPTY_UPDATE: 'Informe pelo menos uma alteração.',
  INVALID_WEEKDAY: 'Selecione um dia da semana válido.',
  INVALID_TIME: 'Informe um horário válido.',
  INVALID_BUSINESS_HOURS_INTERVAL: 'O horário de encerramento deve ser posterior ao de abertura.',
  TITLE_TOO_SHORT: 'Informe um título mais longo.',
  TITLE_TOO_LONG: 'O título excede o tamanho permitido.',
  INVALID_DATETIME: 'Informe uma data e hora válidas.',
  INVALID_BLOCKED_PERIOD_INTERVAL: 'O fim deve ser posterior ao início.',
  INVALID_DATE_RANGE: 'Informe um período válido.',
  INVALID_DATE: 'Informe uma data válida.',
  DATE_OUTSIDE_BOOKING_WINDOW: 'Escolha uma data dentro do período disponível para agendamento.',
  INVALID_APPOINTMENT_STATUS: 'Selecione um status válido.',
  INVALID_POSITIVE_INTEGER: 'Informe um número inteiro positivo.',
  INVALID_PAGE: 'Página inválida.',
  INVALID_LIMIT: 'Quantidade de registros inválida.',
};

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    readonly details: readonly ValidationDetail[] = [],
  ) {
    super(Object.hasOwn(messages, code) ? messages[code] : messages['UNKNOWN_ERROR']);
    this.name = 'ApiError';
  }
}

export function validationMessage(code: string): string {
  return Object.hasOwn(fieldMessages, code) ? fieldMessages[code] : 'Confira este campo.';
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function normalizeApiError(error: unknown): ApiError {
  if (error instanceof ApiError) return error;
  if (!(error instanceof HttpErrorResponse)) return new ApiError(0, 'UNKNOWN_ERROR');
  const status = error.status;
  if (status === 0) return new ApiError(status, 'NETWORK_ERROR');
  if (status >= 200 && status < 300) return new ApiError(status, 'INVALID_RESPONSE');
  // Do not trust server messages or expose response bodies, URLs or stack traces.
  const envelope: unknown = error.error;
  const payload = isRecord(envelope) ? envelope['error'] : undefined;
  if (isRecord(payload) && typeof payload['code'] === 'string') {
    const raw = payload['details'];
    const details: ValidationDetail[] = Array.isArray(raw)
      ? raw.filter((entry): entry is ValidationDetail => isRecord(entry)
          && typeof entry['field'] === 'string' && typeof entry['code'] === 'string')
          .map(({ field, code }) => ({ field, code }))
      : [];
    if (Object.hasOwn(messages, payload['code'])) return new ApiError(status, payload['code'], details);
  }
  const fallback: Readonly<Record<number, string>> = {
    400: 'INVALID_REQUEST', 401: 'UNAUTHORIZED', 403: 'FORBIDDEN',
    404: 'ROUTE_NOT_FOUND', 413: 'PAYLOAD_TOO_LARGE', 415: 'UNSUPPORTED_ENCODING',
    429: 'RATE_LIMIT_EXCEEDED', 503: 'SERVICE_UNAVAILABLE',
  };
  return new ApiError(status, fallback[status] ?? (status >= 500 ? 'INTERNAL_SERVER_ERROR' : 'UNKNOWN_ERROR'));
}
