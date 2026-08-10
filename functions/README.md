# Cloud Function — proxy seguro para a IA

> **Status: pronta, mas ainda não publicada.**
> O deploy exige o plano Blaze do Firebase. Enquanto o projeto estiver no plano
> gratuito, o app usa `VITE_AI_MODE=direct` com a chave restrita por domínio
> (veja `SEGURANCA.md` na raiz). Este código fica aqui aguardando a migração —
> quando ela acontecer, basta seguir os passos abaixo e trocar uma linha do `.env`.

Esta função existe para que a chave da API do Gemini **nunca chegue ao navegador**.
O aplicativo chama a função; a função adiciona a chave e devolve a resposta.

Ela também verifica, no servidor, se o usuário está autenticado e se o e-mail dele
está na coleção `allowlist` — as mesmas regras que o app usa no Firestore.

---

## Passo 1 — Revogar a chave antiga (faça isso primeiro)

A chave que estava escrita no código já foi publicada junto com o site, então
**precisa ser considerada comprometida**, mesmo depois de removida do código.

1. Abra <https://aistudio.google.com/apikey> (ou o Console do Google Cloud → APIs e Serviços → Credenciais).
2. Localize a chave antiga e **exclua** (Delete).
3. Crie uma **nova** chave. É ela que será usada nos passos abaixo.

## Passo 2 — Instalar as dependências

```bash
cd functions
npm install
```

## Passo 3 — Guardar a nova chave no Secret Manager

```bash
firebase functions:secrets:set GEMINI_API_KEY
```

Cole a chave nova quando for solicitado. Ela fica guardada no Google, criptografada,
e nunca aparece no código nem no repositório.

## Passo 4 — Publicar

```bash
firebase deploy --only functions
```

> **Nota sobre custos:** Cloud Functions exige o plano Blaze (pré-pago) do Firebase.
> Ele tem uma cota gratuita generosa e, para uso pessoal, o custo tende a ficar em zero.
> A função está limitada a `maxInstances: 5` para evitar surpresas na fatura.

## Passo 5 — Apontar o app para a função

No arquivo `.env` da raiz do projeto:

```
VITE_AI_MODE=proxy
```

Depois refaça a build (`npm run build`) e publique o site.

---

## Testando localmente sem publicar a função

Se quiser apenas testar na sua máquina, no `.env` da raiz:

```
VITE_AI_MODE=direct
VITE_GEMINI_API_KEY=sua_chave_nova_aqui
```

Neste modo o navegador chama o Google diretamente. **Nunca publique o site com
`VITE_AI_MODE=direct`** — a chave ficaria visível outra vez.
