# Segurança — resumo técnico

> 👉 **Se você quer o passo a passo para executar, abra
> [PASSO-A-PASSO-SEGURANCA.md](./PASSO-A-PASSO-SEGURANCA.md).**
> Este arquivo é a referência técnica do que foi feito e por quê.

## O problema encontrado

A chave da API do Gemini estava escrita em `src/services/gemini.js`. Como o código roda
no navegador, a chave era distribuída junto com o bundle publicado em `dist/` — qualquer
visitante conseguia extraí-la e consumir a cota do projeto.

**A chave antiga (`AQ.Ab8RN6...`) deve ser considerada comprometida e precisa ser
revogada**, mesmo já tendo sido removida do código.

## A solução adotada

A chamada à IA passou a ser intermediada por uma Cloud Function (`functions/index.js`).
A chave fica no Secret Manager do Google e nunca chega ao navegador.

```
Navegador  →  Cloud Function (guarda a chave)  →  API do Gemini
```

### Camadas de proteção da função

| Camada | Implementação |
|---|---|
| Autenticação | `onCall` rejeita requisições sem usuário logado |
| Autorização | Confere a `allowlist` no servidor, não só no cliente |
| Limite por usuário | 100 chamadas/dia, contadas em transação no Firestore |
| Teto de concorrência | `maxInstances: 5` |
| Sem custo ocioso | `minInstances: 0`, `memory: '256MiB'` |
| Tamanho do payload | Máximo de ~1 MB por requisição |

O contador fica na coleção `aiUsage`, bloqueada no `firestore.rules` para acesso via
cliente — só o Admin SDK escreve nela, o que impede o usuário de zerar o próprio limite.

## Os dois modos do cliente

`src/services/gemini.js` respeita a variável `VITE_AI_MODE`:

- **`proxy`** (padrão) — chama a Cloud Function. Único modo aceitável em produção.
- **`direct`** — chama a API do Google direto do navegador, usando `VITE_GEMINI_API_KEY`.
  Útil para desenvolvimento local sem depender do deploy. Emite aviso no console se for
  usado numa build de produção.

Trocar entre os modos não exige nenhuma alteração no restante do aplicativo.

## Sobre a chave do Firebase em `src/firebase.js`

Não é uma vulnerabilidade. A `apiKey` do Firebase é pública por design — identifica o
projeto, não concede acesso. A proteção real vem de `firestore.rules`, que exige usuário
autenticado, presente na `allowlist`, e acessando apenas o próprio `userId`.

## Outros ajustes feitos

- **Git inicializado** — o primeiro commit preserva o estado original do projeto.
- **`.gitignore`** — passa a ignorar `.env`, `.env.*` e `functions/node_modules`.
- **`firebase.json`** criado — configura hosting, functions e regras do Firestore.
- **`src/App.jsx.original-backup` removido** — 1053 linhas mortas, preservadas no
  histórico do Git caso precise consultar.

## Verificações executadas

- `npm run build` — sucesso
- `npx eslint src` — sem erros
- Busca pela chave antiga no `dist/` gerado — **0 ocorrências**
- `functions/index.js` carrega e exporta `callGemini` corretamente
  (firebase-functions 6.6.0, firebase-admin 13.10.0)
