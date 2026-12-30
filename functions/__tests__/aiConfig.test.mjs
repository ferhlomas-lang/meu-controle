import { describe, it, expect } from 'vitest';
import { configDaTarefa, montarPedido, semRaciocinio, erroDeRaciocinio } from '../aiConfig.js';

describe('configuração da IA por tarefa', () => {
  it('preenchimento usa o Flash-Lite com raciocínio mínimo', () => {
    const c = configDaTarefa('extract');
    expect(c.modelos[0]).toBe('gemini-3.5-flash-lite');
    expect(c.raciocinio).toBe('minimal');
  });

  it('tarefa desconhecida ou ausente cai nas dicas, nunca num modelo escolhido pelo navegador', () => {
    expect(configDaTarefa(undefined)).toBe(configDaTarefa('insights'));
    expect(configDaTarefa('gemini-ultra-caro')).toBe(configDaTarefa('insights'));
  });

  it('acrescenta o raciocínio sem perder o resto da configuração nem alterar o original', () => {
    const original = { contents: [1], generationConfig: { responseMimeType: 'application/json' } };
    const pedido = montarPedido(original, 'minimal');
    expect(pedido.generationConfig).toEqual({ responseMimeType: 'application/json', thinkingConfig: { thinkingLevel: 'minimal' } });
    expect(original.generationConfig.thinkingConfig).toBeUndefined();
    expect(montarPedido({ contents: [] }, 'low').generationConfig.thinkingConfig.thinkingLevel).toBe('low');
  });

  it('tira só o raciocínio quando o modelo recusa o campo', () => {
    const pedido = montarPedido({ contents: [], generationConfig: { responseMimeType: 'application/json' } }, 'minimal');
    expect(semRaciocinio(pedido).generationConfig).toEqual({ responseMimeType: 'application/json' });
    expect(erroDeRaciocinio(400, 'Invalid value for thinking_level')).toBe(true);
    expect(erroDeRaciocinio(400, 'API key not valid')).toBe(false);
    expect(erroDeRaciocinio(404, 'thinking')).toBe(false);
  });
});
