# SDD ledger — plan: D:\portifolios\tabnews-prd\docs\prd\PLAN.md

Pre-flight: shared interfaces found (3 rows):

1. Task 3 (01-arquitetura §3 Schema alvo) vs Tasks 6/7 (04/05 TRD) — Task 3 runs FIRST but must contain `hero_image_url`, `status` novos e `home_slots` que só Tasks 6/7 descrevem.
   Ruling: ambos derivam do próprio plano (Global Constraint #3 fixa `hero_image_url`; Task 3 §3 lista o schema alvo; Task 6/7 listam os DDL). Não há dependência de saída — há dependência de fonte comum. Task 10 reconcilia.
   Cost if wrong: `01` e `04`/`05` divergem em nome de coluna → teste `banned-string` pega.

2. Task 3 §5 "Dependências novas por fase" diz "extrair de 03–07" — mas 03–07 não existem quando Task 3 roda. Defeito de plano.
   Ruling: Task 3 escreve §5 a partir das descrições das tarefas do próprio plano (`otpauth`, `pg-boss`, `web-push`, `pg_trgm`, `react-email`); Task 10 reconcilia com o que os arquivos realmente declaram.
   Cost if wrong: tabela de dependências incompleta → correção de 1 linha na Task 10, já prevista no passo "Modify 01-arquitetura.md".

3. Task 2 produz "índice das 5 fases" que Tasks 5–9 devem espelhar — ordem correta (Task 2 antes). Sem conflito.

Pre-flight: source report `docs/relatorio-final-portal-noticias.md` copiado para o worktree (39.3 KB, íntegro).
Pre-flight: `docs/` original perdeu `relatorio-portal-noticias.md` e `Relatório TabNews.md` entre sessões (ação do usuário, não impacta o plano).
Ruling: sessão NÃO movida para o worktree — claude-mem resolve contexto por `cwd`; todos os comandos rodam com `workdir: D:\portifolios\tabnews-prd`. Cost if wrong: nenhum.

Task 1: complete (commits 1e0b004..<HEAD>, tests: node docs/prd/verify.mjs -> exit 1, 8 FAIL (esperado: RED limpo))
Task 1: Ruling: gate do Task 1 e RED limpo, nao GREEN � o proprio plano manda o harness sair exit 1 enquanto os 8 docs nao existem; GREEN e o resultado das Tasks 2-9 � custo se errado: nenhuma, o invariante final e ALL PASS na Task 10.
Task 1: Ruling: safe.directory do plano aponta para D:/portifolios/tabnews (main); ajustado para D:/portifolios/tabnews-prd (worktree) � custo se errado: nenhum, so o caminho do repo.
Task 2: complete (commits 530fd1c..9333b46, tests: node docs/prd/verify.mjs -> 3 novos ok (exists/non-goals/URL externa), 0 FAIL novo)
Task 3: complete (commits 9333b46..e936ba5, tests: node docs/prd/verify.mjs -> ok exists 01-arquitetura.md, 0 FAIL novo)
Task 4: complete (commits e936ba5..6105ef7, tests: node docs/prd/verify.mjs -> ok exists 02-ux-ui.md, 0 FAIL novo). Ruling: plano mandava ler tailwind.config � nao existe Tailwind; tokens derivados de node_modules/@tabnews/ui/dist/ui.css (769 custom props, Primer).
Task 5: complete (commits 6105ef7..0303f6b, tests: node docs/prd/verify.mjs -> 8 novos ok para 03-, 0 FAIL novo)
Task 6: complete (commits 0303f6b..97b17a9, tests: node docs/prd/verify.mjs -> todos os ok de 04- incl. hero_image_url e caption+credit, 0 banned-string)
Task 7: complete (commits 97b17a9..da64061, tests: node docs/prd/verify.mjs -> todos os ok de 05-, 0 FAIL novo)
Task 8: complete (commits da64061..a82e9b8, tests: node docs/prd/verify.mjs -> todos os ok de 06-, 0 FAIL novo)
Task 9: complete (commits a82e9b8..b42a0cb, tests: node docs/prd/verify.mjs -> ALL PASS exit 0). Ruling:07 nasceu sem arquivo:linha (cita sem numero) � corrigido com infra/rate-limit.js:17 real do relatorio 5.3.

Task 10: complete (commits b42a0cb..051a756, tests: verify.mjs -> ALL PASS exit 0)
Task 10: Ruling (checagem 2 - datas): grep 202[6-9]- so retorna cabecalhos '> Data:' de proveniencia em 00/01/02/DESIGN; nenhum doc de fase (03-07) contem data. O check do plano protege contra estimativa virar data (Review Focus #4) - metadado de autoria nao e estimativa. Mantido. Custo se errado: re-leitor ve 3 datas de cabecalho e as ignora.
Task 10: Ruling (01 sec 5): nao exige modify - dependencias declaradas nos TRDs = tabela sec 5 (otpauth/Upstash/Turnstile | web-push/pg_trgm/Resend | gateway | pg-boss). Verificado uma a uma.
Task 10: Pendencia p/ usuario: docs/relatorio-final-portal-noticias.md continua untracked (constraint: commits so em docs/prd/); links ../relatorio-final-portal-noticias.md nos docs apontam pra ele. Decidir se entra no commit.
Task 10: complete (commits b42a0cb..051a756, tests: node docs/prd/verify.mjs → ALL PASS)

Review final (cavecrew-reviewer): 25 achados (2 alta, 12 media, 11 baixa) - todos tratados, commited em 051a756.
Alta 1: rate limit - infra/rate-limit.js:66 rateLimitPaths:[] + early return L104 = Upstash so nao ativa nada; corrigido com RATE_LIMITS e criterio 51a/30min (limite real 50/30min L75-78).
Alta 2: next.config.js:7 pageExtensions ['public.js','workaround.js'] - todos os TRDs reescritos para index.public.js / [slug].public.js; regra documentada em 01 sec 6; sitemap virou rota API + rewrite (sitemap.xml.js nao vira rota).
Medias: reconciliacao busca(Fase1)/2FA(0A) no 00; tabela de endpoints reescrita dos TRDs + tabela de rate limits em 01 sec 2; revisions com DDL no 05 item 2; .env cites por variavel (CSE .env:9-10, Turnstile :11, SMTP :12-13); axe-core em 01 sec5; bin CJS removido; barrel Analytics/Head fora do TabNewsUI; expediente criado no 04 (+ reaproveitar contato/faq/termos-de-uso que JA EXISTEM); /tag atribuida a 0B; hero_image_alt = validacao Joi nao NOT NULL; linha de leitor de tela na auditoria de 04; search_tsv em 01 sec3.1; push/send nao-e-cron no 07; n/d no lugar de [Baixa].
Baixas: arvore do DESIGN + proximo passo; check de data do PLAN restrito a fases 03-07; verify.mjs com guard DDL para media_assets; rankingQueries :49-55 formula / :63-156 faixas.
Gate final: verify.mjs ALL PASS exit 0; greps hero_media_id / datas-em-fases / rotas-sem-public.js = vazios.
Review fix commit: b2645ef (11 files). Pre-commit do repo exigiu eslint-disable no-console/no-unused-expressions em verify.mjs + eslint --fix (CRLF). Gate: ALL PASS exit 0.
