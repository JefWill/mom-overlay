function findDuplicates(values) {
  const seen = new Set();
  const dups = new Set();
  for (const val of values) {
    if (seen.has(val)) {
      dups.add(val);
    } else {
      seen.add(val);
    }
  }
  return Array.from(dups).sort();
}

/**
 * Fonte única das regras de validação dos arquivos JSON em `data/`.
 * Reutilizada por `scripts/validate-data.mjs`, pela engine TypeScript e pelos testes Vitest.
 */
export function validateGameDataCore(bundle) {
  const hardErrors = [];
  const knownGaps = [];

  // 1. Divergência de patch entre arquivos
  const patches = {
    "heroes.json": bundle.heroes.patch,
    "antiques.json": bundle.antiques.patch,
    "routes.json": bundle.routes.patch,
    "augments.json": bundle.augments.patch,
    "strange_exchange.json": bundle.strangeExchange.patch,
  };
  if (new Set(Object.values(patches)).size > 1) {
    hardErrors.push({
      code: "patch_mismatch",
      file: "data/",
      subject: "patch",
      message: `Divergência de patch entre arquivos: ${JSON.stringify(patches)}`,
    });
  }

  // 2. Proveniência mínima (expõe arquivos sem verification_status === "verified")
  const filesWithoutVerifiedProvenance = [];
  const fileEntries = [
    ["heroes.json", bundle.heroes],
    ["antiques.json", bundle.antiques],
    ["routes.json", bundle.routes],
    ["augments.json", bundle.augments],
    ["strange_exchange.json", bundle.strangeExchange],
  ];
  for (const [file, db] of fileEntries) {
    const status = db.provenance?.verification_status ?? "unknown";
    if (status !== "verified") {
      filesWithoutVerifiedProvenance.push(file);
      knownGaps.push({
        code: "missing_provenance",
        file,
        subject: file,
        message: `Arquivo sem proveniência verificada (status: ${status}).`,
      });
    }
  }

  // 3. IDs duplicados
  for (const dup of findDuplicates(bundle.heroes.heroes.map((h) => h.id))) {
    hardErrors.push({
      code: "duplicate_id",
      file: "heroes.json",
      subject: dup,
      message: `ID de herói duplicado: ${dup}`,
    });
  }
  for (const dup of findDuplicates(bundle.heroes.heroes.map((h) => h.gsi_name))) {
    hardErrors.push({
      code: "duplicate_id",
      file: "heroes.json",
      subject: dup,
      message: `gsi_name de herói duplicado: ${dup}`,
    });
  }
  for (const dup of findDuplicates(bundle.antiques.antiques.map((a) => a.id))) {
    hardErrors.push({
      code: "duplicate_id",
      file: "antiques.json",
      subject: dup,
      message: `ID de antiguidade duplicado: ${dup}`,
    });
  }
  for (const dup of findDuplicates(bundle.routes.routes.map((r) => r.id))) {
    hardErrors.push({
      code: "duplicate_id",
      file: "routes.json",
      subject: dup,
      message: `ID de rota duplicado: ${dup}`,
    });
  }
  const allAugmentIds = [
    ...bundle.augments.item_support.map((a) => a.id),
    ...bundle.augments.socket_tools.map((a) => a.id),
    ...bundle.augments.eldritch_modifiers.map((a) => a.id),
  ];
  for (const dup of findDuplicates(allAugmentIds)) {
    hardErrors.push({
      code: "duplicate_id",
      file: "augments.json",
      subject: dup,
      message: `ID de augment duplicado: ${dup}`,
    });
  }
  for (const dup of findDuplicates(bundle.strangeExchange.tracks.map((t) => t.id))) {
    hardErrors.push({
      code: "duplicate_id",
      file: "strange_exchange.json",
      subject: dup,
      message: `ID de trilha Strange Exchange duplicado: ${dup}`,
    });
  }
  const allNodeIds = bundle.strangeExchange.tracks.flatMap((t) => t.nodes.map((n) => n.id));
  for (const dup of findDuplicates(allNodeIds)) {
    hardErrors.push({
      code: "duplicate_id",
      file: "strange_exchange.json",
      subject: dup,
      message: `ID de nó Strange Exchange duplicado: ${dup}`,
    });
  }

  // Índices de referência
  const heroById = new Map(bundle.heroes.heroes.map((h) => [h.id, h]));
  const antiqueById = new Map(bundle.antiques.antiques.map((a) => [a.id, a]));
  const baseItemIds = new Set(Object.keys(bundle.antiques.base_items));
  const fullCatalogIds = new Set([...antiqueById.keys(), ...baseItemIds]);

  // 4. Referências de heróis -> antiguidades
  for (const hero of bundle.heroes.heroes) {
    for (const field of ["allowed_antiques", "main_pool", "flex_pool"]) {
      for (const ref of hero[field]) {
        if (!antiqueById.has(ref)) {
          hardErrors.push({
            code: "broken_reference",
            file: "heroes.json",
            subject: `${hero.id}.${field}`,
            message: `Referência quebrada: ${hero.id}.${field} cita antiguidade inexistente "${ref}".`,
          });
        }
      }
    }
  }

  // 5. Referências de antiguidades -> componentes / upgradable_to
  for (const antique of bundle.antiques.antiques) {
    for (const comp of antique.components) {
      if (!fullCatalogIds.has(comp)) {
        hardErrors.push({
          code: "broken_reference",
          file: "antiques.json",
          subject: `${antique.id}.components`,
          message: `Componente inexistente "${comp}" na receita de "${antique.id}".`,
        });
      }
    }
    if (antique.upgradable_to && !antiqueById.has(antique.upgradable_to)) {
      hardErrors.push({
        code: "broken_reference",
        file: "antiques.json",
        subject: `${antique.id}.upgradable_to`,
        message: `upgradable_to inexistente "${antique.upgradable_to}" em "${antique.id}".`,
      });
    }
  }

  // 6. Rotas -> heróis, souvenirs, antiguidades permitidas e itens fora do catálogo
  const routeHeroes = new Set();
  const routeItemsMissingSet = new Set();

  for (const route of bundle.routes.routes) {
    routeHeroes.add(route.hero_id);
    const hero = heroById.get(route.hero_id);
    if (!hero) {
      hardErrors.push({
        code: "broken_reference",
        file: "routes.json",
        subject: `${route.id}.hero_id`,
        message: `Rota "${route.id}" referencia herói inexistente "${route.hero_id}".`,
      });
      continue;
    }

    const exclusiveSouvenirs = new Set(hero.exclusive_souvenirs);
    if (!exclusiveSouvenirs.has(route.starting_souvenir)) {
      hardErrors.push({
        code: "broken_reference",
        file: "routes.json",
        subject: `${route.id}.starting_souvenir`,
        message: `starting_souvenir "${route.starting_souvenir}" não consta em ${hero.id}.exclusive_souvenirs.`,
      });
    }
    for (const alt of route.alternate_souvenirs) {
      if (!exclusiveSouvenirs.has(alt)) {
        hardErrors.push({
          code: "broken_reference",
          file: "routes.json",
          subject: `${route.id}.alternate_souvenirs`,
          message: `alternate_souvenir "${alt}" não consta em ${hero.id}.exclusive_souvenirs.`,
        });
      }
    }

    const routeItems = [
      ...route.chapter_buy_order.chapter_1,
      ...route.chapter_buy_order.chapter_2,
      ...route.chapter_buy_order.chapter_3,
      ...route.boss_survival_items,
    ];
    for (const itemId of routeItems) {
      const antique = antiqueById.get(itemId);
      if (antique && !antique.is_intermediate && !hero.allowed_antiques.includes(antique.id)) {
        hardErrors.push({
          code: "forbidden_route_antique",
          file: "routes.json",
          subject: `${route.id}.${itemId}`,
          message: `Rota "${route.id}" recomenda antiguidade final "${itemId}" fora de ${hero.id}.allowed_antiques.`,
        });
      }
      if (!fullCatalogIds.has(itemId)) {
        routeItemsMissingSet.add(itemId);
      }
    }
  }

  const routeItemsMissingFromCatalog = Array.from(routeItemsMissingSet).sort();
  for (const itemId of routeItemsMissingFromCatalog) {
    knownGaps.push({
      code: "route_item_missing_from_catalog",
      file: "routes.json",
      subject: itemId,
      message: `Item "${itemId}" citado em rota(s), mas ausente do catálogo local (antiques.json).`,
    });
  }

  // 7. Itens passivos em augments.json ausentes do catálogo local
  const passiveItemsMissingFromCatalog = bundle.augments.passive_or_no_cooldown_items
    .filter((id) => !fullCatalogIds.has(id))
    .sort();
  for (const itemId of passiveItemsMissingFromCatalog) {
    knownGaps.push({
      code: "passive_item_missing_from_catalog",
      file: "augments.json",
      subject: itemId,
      message: `Item passivo "${itemId}" listado em augments.json, mas ausente do catálogo local (antiques.json).`,
    });
  }

  // 8. Heróis sem rota curada
  const heroesWithoutRoutes = bundle.heroes.heroes
    .map((h) => h.id)
    .filter((id) => !routeHeroes.has(id))
    .sort();
  for (const heroId of heroesWithoutRoutes) {
    knownGaps.push({
      code: "hero_without_route",
      file: "routes.json",
      subject: heroId,
      message: `Herói "${heroId}" não possui rota curada em routes.json.`,
    });
  }

  return {
    patches,
    hardErrors,
    knownGaps,
    summary: {
      hardErrorCount: hardErrors.length,
      knownGapCount: knownGaps.length,
      routeItemsMissingFromCatalog,
      passiveItemsMissingFromCatalog,
      heroesWithoutRoutes,
      filesWithoutVerifiedProvenance,
    },
  };
}

export function formatDataValidationReport(report) {
  const lines = [];
  lines.push("=== Relatório de Validação de Dados (MoM Overlay) ===");
  lines.push(`Patches: ${JSON.stringify(report.patches)}`);
  lines.push(
    `Erros estruturais críticos (hardErrors): ${report.summary.hardErrorCount} | Lacunas abertas (knownGaps): ${report.summary.knownGapCount}`
  );
  if (report.hardErrors.length > 0) {
    lines.push("\n[ERROS CRÍTICOS]");
    for (const err of report.hardErrors) {
      lines.push(`  - [${err.code}] ${err.file} (${err.subject}): ${err.message}`);
    }
  }
  lines.push(
    `\nItens de rotas fora do catálogo (${report.summary.routeItemsMissingFromCatalog.length}): ${report.summary.routeItemsMissingFromCatalog.join(", ") || "nenhum"}`
  );
  lines.push(
    `Itens passivos de augments fora do catálogo (${report.summary.passiveItemsMissingFromCatalog.length}): ${report.summary.passiveItemsMissingFromCatalog.join(", ") || "nenhum"}`
  );
  lines.push(
    `Heróis sem rota curada (${report.summary.heroesWithoutRoutes.length}): ${report.summary.heroesWithoutRoutes.join(", ") || "nenhum"}`
  );
  lines.push(
    `Arquivos sem proveniência verificada (${report.summary.filesWithoutVerifiedProvenance.length}): ${report.summary.filesWithoutVerifiedProvenance.join(", ") || "nenhum"}`
  );

  if (report.summary.hardErrorCount > 0) {
    lines.push("\nSTATUS: FALHA — corrija os erros estruturais críticos acima.");
  } else if (report.summary.knownGapCount > 0) {
    lines.push(
      `\nSTATUS: 0 erros estruturais críticos, porém ${report.summary.knownGapCount} lacuna(s) aberta(s) de dados — base NÃO verificada (aguardando OCR/fonte primária).`
    );
  } else {
    lines.push("\nSTATUS: OK — 0 erros estruturais e 0 lacunas abertas.");
  }

  return lines.join("\n");
}
