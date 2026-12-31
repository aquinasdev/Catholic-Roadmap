---
name: curriculo-catolico
description: >-
  Diretrizes obrigatórias do projeto Currículo Católico (MVP). Usar sempre que
  estiver estruturando a aplicação, criando ou editando tópicos em
  content/topics/, configurando o grafo de pré-requisitos ou revisando código e
  conteúdo deste repositório.
---

# Regras do Currículo Católico (MVP)

Siga rigorosamente todas as regras abaixo em qualquer tarefa de código, arquitetura ou conteúdo neste projeto.

## 1. Stack obrigatória

Utilize exclusivamente a stack definida para o MVP:
- **Astro**
- **React** (usado apenas como ilhas interativas)
- **TypeScript**
- **Tailwind CSS**
- **`@xyflow/react`**
- **`@dagrejs/dagre`**

Não introduza frameworks ou bibliotecas alternativas de UI, grafo ou layout sem solicitação explícita.

## 2. Fonte única da verdade (pré-requisitos)

- Os pré-requisitos de cada tópico devem existir **apenas** no frontmatter de cada arquivo `.md` dentro de `content/topics/`.
- Nunca duplique relações de pré-requisitos em arquivos JSON/TS paralelos, bancos estáticos ou listas hardcoded no código do grafo; o grafo deve derivar diretamente do frontmatter em `content/topics/`.

## 3. Direitos autorais

- **Nunca** copie texto integral do Catecismo da Igreja Católica (CIC), de Bíblias modernas ou de livros protegidos por direitos autorais.
- Use apenas **links oficiais** (ex.: `vatican.va`) ou a **indicação bibliográfica da obra**.

## 4. Rigor doutrinário

- **Nunca** invente ou cite de memória números de parágrafos do CIC, documentos de concílios ou citações de Padres da Igreja.
- Utilize **somente** referências fornecidas explicitamente no prompt pelo usuário. Se uma referência necessária não tiver sido fornecida, sinalize a lacuna em vez de preencher de memória.

## 5. Estrutura obrigatória de cada tópico

Todo arquivo `.md` em `content/topics/` deve declarar obrigatoriamente no frontmatter:
- Bloco `authorityMap` contendo:
  - `doctrine`
  - `theologicalSchools`
  - `devotion`
- Campo `review.status`

## Checklist de validação

Antes de concluir qualquer criação ou edição:
1. Conferir se nenhuma dependência fora da stack obrigatória foi introduzida sem autorização.
2. Confirmar que pré-requisitos residem somente no frontmatter dos arquivos em `content/topics/`.
3. Verificar que nenhum trecho integral de obra protegida (CIC, Bíblias modernas, livros) foi copiado.
4. Confirmar que todas as referências doutrinárias (parágrafos do CIC, concílios, Padres da Igreja) vieram explicitamente do prompt.
5. Validar que todo tópico em `content/topics/` contém `authorityMap` (`doctrine`, `theologicalSchools`, `devotion`) e `review.status`.
