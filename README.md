# FinControl

Aplicativo de controle financeiro pessoal: lançamentos, cartões de crédito com
cálculo automático de fatura, orçamentos por categoria e importação por planilha.

> 👉 **Primeira vez aqui, ou vai publicar o app?**
> Comece por **[COMECE-AQUI.md](./COMECE-AQUI.md)** — passo a passo em português,
> escrito para quem não programa.

---

## Comandos do dia a dia

| Comando | O que faz |
|---|---|
| `npm install` | Instala as dependências (só na primeira vez) |
| `npm run dev` | Roda o app na sua máquina para testar |
| `npm test` | Roda os 46 testes automáticos |
| `npm run build` | Gera a versão publicável |
| `npm run lint` | Confere a qualidade do código |
| `firebase deploy --only hosting` | Publica o site |

## Como o projeto está organizado

```
src/
  components/     telas e modais
  hooks/          conexão com o Firestore (transações, cartões, categorias, orçamentos)
  utils/          regras de negócio sem interface
    invoice.js      cálculo de fechamento e vencimento de fatura
    csv.js          leitura e escrita de planilhas
    importer.js     validação das linhas importadas
    __tests__/      testes automáticos
  services/
    gemini.js     integração com a IA
functions/        programa que protege a chave da IA no servidor
```

## Tecnologias

React 19 + Vite 8, Tailwind CSS 4, Firebase (Authentication, Firestore e Cloud
Functions) e Vitest para os testes.

## Segurança

- O acesso é restrito à coleção `allowlist` do Firestore, validada tanto no app
  quanto no servidor.
- A chave da API de IA fica no Secret Manager do Google e nunca chega ao navegador.
- Cada usuário tem limite de 100 chamadas de IA por dia.
- O arquivo `.env` **nunca** deve ser versionado nem compartilhado.

Detalhes técnicos em [SEGURANCA.md](./SEGURANCA.md).
