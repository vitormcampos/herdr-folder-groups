# Herdr Folder Groups

Um mod de sidebar para o [Herdr](https://herdr.dev): lista de spaces organizada
em **grupos manuais** (CRUD completo), cada grupo com sua cor sólida. Spaces
agrupados ficam indentados sob o grupo; os demais ficam em “Sem grupo”.

## Uso

Coloque o mod em `~/.config/herdr-app/mods/herdr-folder-groups/` e use-o no
bloco de spaces da sidebar do seu layout:

```json
{ "id": "spaces", "type": "block", "content": { "mod": "herdr-folder-groups" } }
```

Valide com `herdr-app check ~/.config/herdr-app/mods/herdr-folder-groups`.

## Grupos

- **Criar**: botão `+` no header (nome + cor; validação de nome vazio/duplicado).
- **Renomear** (`✎`), **trocar a cor** (clique no quadrado do grupo) e
  **excluir** (`×`, com confirmação — os spaces voltam para “Sem grupo”).
- **Mover spaces**: botão `⇄` em cada linha abre o picker de grupos.
- **Reordenar**: arrastar a linha reordena dentro do grupo (e dentro de
  “Sem grupo”) via `space.move`, restrito à mesma máquina.
- **Recolher/expandir**: clique no header do grupo ou de “Sem grupo”.
- No modo rail da sidebar (<160px), a lista vira quadrados coloridos clicáveis.

Os grupos e atribuições persistem em
`shared("herdr-folder-groups.groups")` e
`shared("herdr-folder-groups.assignments")`.

## i18n

Os textos vivem em `locales/pt.json` e `locales/en.json` (o loader de mods do
Herdr não aceita `import` de JSON, então o `i18n.js` os lê com
`readTextFile` + `JSON.parse` uma vez por start, com cache compartilhado).
O Herdr ainda não expõe o idioma da UI aos mods, então não há detecção
automática: o idioma vem de `props.locale` no layout quando presente, e o
padrão é inglês. Para outro idioma: crie `locales/<idioma>.json` e adicione o
código a `SUPPORTED` em `i18n.js`.
