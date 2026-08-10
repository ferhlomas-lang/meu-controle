# Segurança — chave da API de IA

## O problema

A chave da API do Gemini estava escrita dentro de `src/services/gemini.js`. Como esse
código roda no navegador, a chave ia junto com o site publicado — qualquer pessoa que
abrisse o site conseguia extraí-la e gastar a sua cota.

A chave foi removida do código. Agora ela vem de um arquivo `.env` que **não é
versionado**. Mas isso resolve apenas metade do problema: no modo `direct`, a chave
ainda vai para o navegador na hora do build.

Como você está no plano gratuito, a solução prática é **restringir a chave** para que,
mesmo visível, ela não sirva para mais ninguém.

---

## O que fazer agora (30 minutos, custo zero)

### 1. Revogar a chave antiga

A chave que estava no código já foi publicada. Considere-a comprometida.

1. Abra <https://aistudio.google.com/apikey>
2. Exclua a chave antiga (a que começa com `AQ.Ab8RN6...`)
3. Crie uma chave nova

### 2. Restringir a chave nova por domínio

No Console do Google Cloud → **APIs e Serviços → Credenciais** → clique na chave nova:

- **Restrições de aplicativo** → escolha *Sites* (HTTP referrers)
- Adicione apenas os seus domínios, por exemplo:
  - `https://meu-fincontrol.web.app/*`
  - `https://meu-fincontrol.firebaseapp.com/*`
  - `http://localhost:5173/*` (para desenvolvimento)
- **Restrições de API** → marque somente *Generative Language API*

Com isso, a chave copiada do seu site não funciona a partir de outro domínio.

### 3. Definir uma cota diária

Ainda no Console → **APIs e Serviços → Generative Language API → Cotas**.
Defina um teto diário de requisições compatível com o seu uso.
Assim, mesmo num cenário ruim, o prejuízo é limitado.

### 4. Criar o arquivo `.env`

Na raiz do projeto:

```
VITE_AI_MODE=direct
VITE_GEMINI_API_KEY=sua_chave_nova_aqui
```

Depois rode `npm run build` normalmente.

---

## Limitação honesta desta abordagem

A restrição por domínio é o padrão da indústria para chaves de front-end, mas não é
infalível: o cabeçalho `Referer` pode ser falsificado por alguém determinado. Para uso
pessoal e fase de validação, combinado com a cota diária, o risco é aceitável.

## Quando migrar para a solução definitiva

Quando o app tiver clientes pagantes ou volume relevante de uso, vale mover a chamada
da IA para o servidor. **O código já está pronto** em `functions/` — basta ativar o
plano Blaze do Firebase, rodar o deploy e trocar o `.env` para `VITE_AI_MODE=proxy`.
Nenhuma alteração no restante do app é necessária.

> O plano Blaze é pré-pago mas mantém a cota gratuita: para uso pessoal, a fatura
> costuma ficar em R$ 0. A função já vem limitada a 5 instâncias para evitar sustos.

### Alternativa gratuita, se preferir não usar o Blaze

Um Cloudflare Worker no plano gratuito (100 mil requisições por dia) pode fazer o mesmo
papel de proxy sem custo. Exige manter uma segunda plataforma, mas é uma opção real.

---

## Outros pontos já resolvidos

- **Git inicializado**: o projeto agora tem histórico. Qualquer erro futuro é reversível.
- **`.gitignore` atualizado**: `.env` e `functions/node_modules` nunca serão versionados.
- **`App.jsx.original-backup` removido**: 1053 linhas mortas em `src/`, preservadas no
  primeiro commit caso precise consultar.

## Sobre a chave do Firebase (`src/firebase.js`)

Essa **não** é um problema. A `apiKey` do Firebase é pública por design — ela apenas
identifica o projeto. Quem protege os seus dados são as regras do Firestore em
`firestore.rules`, que hoje exigem usuário autenticado, presente na `allowlist` e
acessando apenas o próprio `userId`. Está correto.
