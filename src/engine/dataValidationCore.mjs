const CANONICAL_HERO_IDS = [
  "arc_warden",
  "axe",
  "bex_and_bogg",
  "crystal_maiden",
  "dark_seer",
  "dawnbreaker",
  "dazzle",
  "gyrocopter",
  "hoodwink",
  "invoker",
  "keeper_of_the_light",
  "kez",
  "kunkka",
  "largo",
  "legion_commander",
  "lina",
  "marci",
  "mars",
  "mirana",
  "muerta",
  "oracle",
  "snapfire",
  "sniper",
  "spirit_breaker",
  "techies",
  "timbersaw",
  "troll_warlord",
  "ursa",
  "venomancer",
  "void_spirit",
  "windranger",
];

const CANONICAL_HERO_ID_SET = new Set(CANONICAL_HERO_IDS);

const FORBIDDEN_EMPIRICAL_KEYS = new Set([
  "win_rate",
  "winrate",
  "overall_win_rate_pct",
  "harlequin_plus_win_rate_pct",
  "delta_pp",
  "sample_runs",
  "runs_text",
  "runs_exact",
  "hero_total_runs_exact",
  "souvenir_runs_text",
  "souvenir_runs_exact",
  "picked_pct",
  "peak_damage_text",
  "median_damage_text",
  "top_souvenir_pairs",
  "npc_highlights",
  "best_allies",
  "worst_allies",
  "empirical",
]);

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

function isVerifiedStatus(status) {
  return (
    status === "verified_primary_game" ||
    status === "verified_from_image" ||
    status === "verified_public_tracker"
  );
}

function validateVerifiedProvenance(hardErrors, file, subject, prov) {
  const status = prov?.verification_status;
  if (!isVerifiedStatus(status)) return;

  const missing = [];
  if (!prov?.source || String(prov.source).trim() === "") missing.push("source");
  if (!prov?.source_date || String(prov.source_date).trim() === "") missing.push("source_date");
  if (!prov?.patch || String(prov.patch).trim() === "") missing.push("patch");
  if (prov?.confidence == null || String(prov.confidence).trim() === "") missing.push("confidence");
  if (!Array.isArray(prov?.evidence) || prov.evidence.length === 0) missing.push("evidence");

  if (missing.length > 0) {
    hardErrors.push({
      code: "invalid_provenance",
      file,
      subject,
      message: `Registro marcado como "${status}" sem campos obrigatórios de proveniência: ${missing.join(", ")}.`,
    });
  }
}

function scanForEmpiricalKeys(value, file, pathLabel, hardErrors) {
  if (!value || typeof value !== "object") return;
  if (Array.isArray(value)) {
    value.forEach((item, idx) => scanForEmpiricalKeys(item, file, `${pathLabel}[${idx}]`, hardErrors));
    return;
  }
  for (const [key, child] of Object.entries(value)) {
    if (FORBIDDEN_EMPIRICAL_KEYS.has(key)) {
      hardErrors.push({
        code: "empirical_field_in_catalog",
        file,
        subject: `${pathLabel}.${key}`,
        message: `Campo empírico/recomendação "${key}" encontrado dentro do catálogo determinístico ${file}.`,
      });
    } else {
      scanForEmpiricalKeys(child, file, `${pathLabel}.${key}`, hardErrors);
    }
  }
}

/**
 * Fonte única das regras de validação dos arquivos JSON em `data/` (Schema v2 + legados).
 * Reutilizada por `scripts/validate-data.mjs`, pela engine TypeScript e pelos testes Vitest.
 */
export function validateGameDataCore(bundle) {
  const hardErrors = [];
  const knownGaps = [];

  // 1. Divergência de patch (v2 entre si e legados entre si; divergência v2 x legado é lacuna explícita)
  const v2Patches = {
    "heroes.json": bundle.heroes.patch,
    "souvenirs.json": bundle.souvenirs.patch,
    "items.json": bundle.items.patch,
    "routes.json": bundle.routes.patch,
    "antiques.json": bundle.antiques.patch,
  };
  const legacyPatches = {
    "augments.json": bundle.augments.patch,
    "strange_exchange.json": bundle.strangeExchange.patch,
  };
  const patches = { ...v2Patches, ...legacyPatches };

  const distinctV2 = new Set(Object.values(v2Patches));
  const distinctLegacy = new Set(Object.values(legacyPatches));

  if (distinctV2.size > 1) {
    hardErrors.push({
      code: "patch_mismatch",
      file: "data/",
      subject: "v2_patch",
      message: `Divergência de patch entre arquivos v2: ${JSON.stringify(v2Patches)}`,
    });
  }
  if (distinctLegacy.size > 1) {
    hardErrors.push({
      code: "patch_mismatch",
      file: "data/",
      subject: "legacy_patch",
      message: `Divergência de patch entre arquivos legados: ${JSON.stringify(legacyPatches)}`,
    });
  }
  if (distinctV2.size === 1 && distinctLegacy.size === 1) {
    const [pV2] = distinctV2;
    const [pLeg] = distinctLegacy;
    if (pV2 !== pLeg) {
      knownGaps.push({
        code: "legacy_patch_unreconciled",
        file: "data/",
        subject: "patch",
        message: `Arquivos legados (augments/strange_exchange) permanecem marcados como "${pLeg}" enquanto os arquivos v2 usam "${pV2}". Reconciliação prevista para a próxima rodada.`,
      });
    }
  }

  // 2. Proveniência de arquivos e registros verificados
  const filesWithoutVerifiedProvenance = [];
  const fileEntries = [
    ["heroes.json", bundle.heroes],
    ["souvenirs.json", bundle.souvenirs],
    ["items.json", bundle.items],
    ["routes.json", bundle.routes],
    ["antiques.json", bundle.antiques],
    ["augments.json", bundle.augments],
    ["strange_exchange.json", bundle.strangeExchange],
  ];
  for (const [file, db] of fileEntries) {
    const status = db.provenance?.verification_status ?? "unknown";
    if (!isVerifiedStatus(status)) {
      filesWithoutVerifiedProvenance.push(file);
      knownGaps.push({
        code: "missing_provenance",
        file,
        subject: file,
        message: `Arquivo ainda não verificado integralmente (status: ${status}).`,
      });
    } else {
      validateVerifiedProvenance(hardErrors, file, `${file}.provenance`, db.provenance);
    }
  }

  // 3. Separação estrita: zero estatística empírica dentro de catálogos determinísticos
  scanForEmpiricalKeys(bundle.heroes, "heroes.json", "heroes", hardErrors);
  scanForEmpiricalKeys(bundle.souvenirs, "souvenirs.json", "souvenirs", hardErrors);
  scanForEmpiricalKeys(bundle.items, "items.json", "items", hardErrors);
  scanForEmpiricalKeys(bundle.antiques, "antiques.json", "antiques", hardErrors);

  // 4. Roster canônico de exatamente 31 heróis
  const presentHeroIds = bundle.heroes.heroes.map((h) => h.id);
  if (presentHeroIds.length !== CANONICAL_HERO_IDS.length) {
    hardErrors.push({
      code: "roster_count_mismatch",
      file: "heroes.json",
      subject: "heroes",
      message: `Esperados ${CANONICAL_HERO_IDS.length} heróis canônicos, encontrados ${presentHeroIds.length}.`,
    });
  }
  for (const id of presentHeroIds) {
    if (!CANONICAL_HERO_ID_SET.has(id)) {
      hardErrors.push({
        code: "non_canonical_hero",
        file: "heroes.json",
        subject: id,
        message: `Herói "${id}" não pertence ao roster canônico de 31 heróis do Midway of Madness.`,
      });
    }
  }
  const presentHeroSet = new Set(presentHeroIds);
  for (const canonicalId of CANONICAL_HERO_IDS) {
    if (!presentHeroSet.has(canonicalId)) {
      hardErrors.push({
        code: "roster_count_mismatch",
        file: "heroes.json",
        subject: canonicalId,
        message: `Herói canônico ausente em heroes.json: "${canonicalId}".`,
      });
    }
  }

  // 5. IDs duplicados
  for (const dup of findDuplicates(presentHeroIds)) {
    hardErrors.push({
      code: "duplicate_id",
      file: "heroes.json",
      subject: dup,
      message: `ID de herói duplicado: ${dup}`,
    });
  }
  for (const dup of findDuplicates(bundle.heroes.heroes.map((h) => h.gsi_name).filter(Boolean))) {
    hardErrors.push({
      code: "duplicate_id",
      file: "heroes.json",
      subject: dup,
      message: `gsi_name de herói duplicado: ${dup}`,
    });
  }
  for (const dup of findDuplicates(bundle.souvenirs.souvenirs.map((s) => s.id))) {
    hardErrors.push({
      code: "duplicate_id",
      file: "souvenirs.json",
      subject: dup,
      message: `ID de souvenir duplicado: ${dup}`,
    });
  }
  for (const dup of findDuplicates(bundle.items.items.map((i) => i.id))) {
    hardErrors.push({
      code: "duplicate_id",
      file: "items.json",
      subject: dup,
      message: `ID de item duplicado: ${dup}`,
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
  const souvenirById = new Map(bundle.souvenirs.souvenirs.map((s) => [s.id, s]));
  const itemById = new Map(bundle.items.items.map((i) => [i.id, i]));
  const antiqueById = new Map(bundle.antiques.antiques.map((a) => [a.id, a]));
  const baseItemIds = new Set(Object.keys(bundle.antiques.base_items));
  const fullItemCatalogIds = new Set([
    ...itemById.keys(),
    ...antiqueById.keys(),
    ...baseItemIds,
  ]);
  const legacyCatalogIds = new Set([...antiqueById.keys(), ...baseItemIds]);

  // 6. Validação de heróis (pool trap, contagem exata, refs, proveniência e lacunas)
  const unverifiedHeroes = [];
  const verifiedAntiquePoolHeroes = [];
  const heroesWithUnverifiedAntiquePool = [];
  const heroesWithUnknownGsiName = [];

  for (const hero of bundle.heroes.heroes) {
    validateVerifiedProvenance(hardErrors, "heroes.json", hero.id, hero.provenance);

    if (!isVerifiedStatus(hero.provenance?.verification_status)) {
      unverifiedHeroes.push(hero.id);
    }

    if (hero.gsi_name === null) {
      heroesWithUnknownGsiName.push(hero.id);
      knownGaps.push({
        code: "unknown_gsi_name",
        file: "heroes.json",
        subject: hero.id,
        message: `Herói "${hero.id}" está sem gsi_name confirmado (aguardando captura GSI ao vivo).`,
      });
    }

    if (hero.allowed_antiques_status === "unverified") {
      heroesWithUnverifiedAntiquePool.push(hero.id);
      if (hero.allowed_antiques !== null) {
        hardErrors.push({
          code: "empty_unverified_pool_trap",
          file: "heroes.json",
          subject: `${hero.id}.allowed_antiques`,
          message: `Herói "${hero.id}" tem allowed_antiques_status="unverified", portanto allowed_antiques deve ser null (nunca array vazio ou lista inferida).`,
        });
      }
      knownGaps.push({
        code: "unverified_antique_pool",
        file: "heroes.json",
        subject: hero.id,
        message: `Pool nominal allowed_antiques de "${hero.id}" ainda não verificado.`,
      });
    } else if (hero.allowed_antiques_status === "verified") {
      verifiedAntiquePoolHeroes.push(hero.id);
      if (!isVerifiedStatus(hero.provenance?.verification_status)) {
        hardErrors.push({
          code: "invalid_provenance",
          file: "heroes.json",
          subject: `${hero.id}.provenance`,
          message: `Herói "${hero.id}" tem allowed_antiques_status="verified", mas sua proveniência não possui status verificado.`,
        });
      }
      if (
        !Array.isArray(hero.allowed_antiques) ||
        hero.allowed_antiques_count_observed == null ||
        hero.allowed_antiques.length !== hero.allowed_antiques_count_observed
      ) {
        hardErrors.push({
          code: "allowed_antiques_count_mismatch",
          file: "heroes.json",
          subject: `${hero.id}.allowed_antiques`,
          message: `Contagem divergente em "${hero.id}": allowed_antiques tem ${Array.isArray(hero.allowed_antiques) ? hero.allowed_antiques.length : "null"} item(ns), mas allowed_antiques_count_observed=${hero.allowed_antiques_count_observed ?? "null"}.`,
        });
      }
      if (Array.isArray(hero.allowed_antiques)) {
        for (const dup of findDuplicates(hero.allowed_antiques)) {
          hardErrors.push({
            code: "duplicate_id",
            file: "heroes.json",
            subject: `${hero.id}.allowed_antiques`,
            message: `Antiguidade duplicada "${dup}" em ${hero.id}.allowed_antiques.`,
          });
        }
        for (const ref of hero.allowed_antiques) {
          const targetAntique = antiqueById.get(ref);
          if (!targetAntique) {
            hardErrors.push({
              code: "broken_reference",
              file: "heroes.json",
              subject: `${hero.id}.allowed_antiques`,
              message: `Referência quebrada: ${hero.id}.allowed_antiques cita antiguidade inexistente "${ref}".`,
            });
          } else if (!isVerifiedStatus(targetAntique.provenance?.verification_status)) {
            hardErrors.push({
              code: "broken_reference",
              file: "heroes.json",
              subject: `${hero.id}.allowed_antiques`,
              message: `Referência inválida: ${hero.id}.allowed_antiques (verified) cita antiguidade ainda não verificada "${ref}".`,
            });
          }
        }
      }
    }

    for (const sid of hero.known_souvenir_ids ?? []) {
      if (!souvenirById.has(sid)) {
        hardErrors.push({
          code: "broken_reference",
          file: "heroes.json",
          subject: `${hero.id}.known_souvenir_ids`,
          message: `Herói "${hero.id}" referencia souvenir inexistente "${sid}".`,
        });
      }
    }
  }

  // 7. Validação de souvenirs e itens (proveniência, refs e custos nulos)
  for (const souvenir of bundle.souvenirs.souvenirs) {
    validateVerifiedProvenance(hardErrors, "souvenirs.json", souvenir.id, souvenir.provenance);
    for (const hid of souvenir.observed_hero_ids ?? []) {
      if (!heroById.has(hid)) {
        hardErrors.push({
          code: "broken_reference",
          file: "souvenirs.json",
          subject: `${souvenir.id}.observed_hero_ids`,
          message: `Souvenir "${souvenir.id}" referencia herói inexistente "${hid}".`,
        });
      }
    }
  }

  const itemsWithNullCost = [];
  for (const item of bundle.items.items) {
    validateVerifiedProvenance(hardErrors, "items.json", item.id, item.provenance);
    if (item.cost === null) {
      itemsWithNullCost.push(item.id);
      knownGaps.push({
        code: "missing_item_cost",
        file: "items.json",
        subject: item.id,
        message: `Item "${item.id}" sem custo em fonte primária (cost: null).`,
      });
    }
  }

  // 8. Referências, proveniência e lacunas de antiguidades / base_items (Schema v2)
  for (const [baseId, baseItem] of Object.entries(bundle.antiques.base_items)) {
    validateVerifiedProvenance(hardErrors, "antiques.json", `base_items.${baseId}`, baseItem.provenance);
  }

  let reconciledAntiquesCount = 0;
  const unverifiedAntiques = [];
  const antiquesMissingSlotsOrRoles = [];

  for (const antique of bundle.antiques.antiques) {
    validateVerifiedProvenance(hardErrors, "antiques.json", antique.id, antique.provenance);

    if (isVerifiedStatus(antique.provenance?.verification_status)) {
      reconciledAntiquesCount += 1;
      if (antique.augment_slots === null || antique.roles === null) {
        antiquesMissingSlotsOrRoles.push(antique.id);
        knownGaps.push({
          code: "missing_antique_slots_or_roles",
          file: "antiques.json",
          subject: antique.id,
          message: `Antiguidade "${antique.id}" reconciliada, mas augment_slots/roles permanecem null (sem fonte primária).`,
        });
      }
    } else {
      unverifiedAntiques.push(antique.id);
      knownGaps.push({
        code: "unverified_antique",
        file: "antiques.json",
        subject: antique.id,
        message: `Antiguidade "${antique.id}" fora do slice ainda não verificada.`,
      });
    }

    for (const comp of antique.components ?? []) {
      if (!legacyCatalogIds.has(comp)) {
        hardErrors.push({
          code: "broken_reference",
          file: "antiques.json",
          subject: `${antique.id}.components`,
          message: `Componente inexistente "${comp}" na receita de "${antique.id}".`,
        });
      }
    }
    for (const altList of antique.alt_recipes ?? []) {
      for (const comp of altList) {
        if (!legacyCatalogIds.has(comp)) {
          hardErrors.push({
            code: "broken_reference",
            file: "antiques.json",
            subject: `${antique.id}.alt_recipes`,
            message: `Componente inexistente "${comp}" em alt_recipes de "${antique.id}".`,
          });
        }
      }
    }
    const upgrades = Array.isArray(antique.upgradable_to)
      ? antique.upgradable_to
      : antique.upgradable_to
      ? [antique.upgradable_to]
      : [];
    for (const up of upgrades) {
      if (!antiqueById.has(up)) {
        hardErrors.push({
          code: "broken_reference",
          file: "antiques.json",
          subject: `${antique.id}.upgradable_to`,
          message: `upgradable_to inexistente "${up}" em "${antique.id}".`,
        });
      }
    }
  }

  // 9. Rotas empíricas -> heróis, souvenirs, itens verificados, aliados e ícones não verificados
  const routeHeroes = new Set();
  const routeItemsMissingSet = new Set();
  const unverifiedCoreIconCount = { count: 0 };

  for (const route of bundle.routes.routes) {
    validateVerifiedProvenance(hardErrors, "routes.json", route.id, route.provenance);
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

    const heroSouvenirs = new Set(hero.known_souvenir_ids ?? []);
    if (!souvenirById.has(route.starting_souvenir_id) || !heroSouvenirs.has(route.starting_souvenir_id)) {
      hardErrors.push({
        code: "broken_reference",
        file: "routes.json",
        subject: `${route.id}.starting_souvenir_id`,
        message: `starting_souvenir_id "${route.starting_souvenir_id}" inválido ou ausente em ${hero.id}.known_souvenir_ids.`,
      });
    }
    for (const alt of route.alternate_souvenir_ids ?? []) {
      if (!souvenirById.has(alt) || !heroSouvenirs.has(alt)) {
        hardErrors.push({
          code: "broken_reference",
          file: "routes.json",
          subject: `${route.id}.alternate_souvenir_ids`,
          message: `alternate_souvenir_id "${alt}" inválido ou ausente em ${hero.id}.known_souvenir_ids.`,
        });
      }
    }
    for (const pair of route.top_souvenir_pairs ?? []) {
      for (const sid of pair.souvenir_ids ?? []) {
        if (!souvenirById.has(sid) || !heroSouvenirs.has(sid)) {
          hardErrors.push({
            code: "broken_reference",
            file: "routes.json",
            subject: `${route.id}.top_souvenir_pairs`,
            message: `Par de souvenirs em "${route.id}" cita "${sid}" inexistente ou ausente em ${hero.id}.known_souvenir_ids.`,
          });
        }
      }
    }

    for (const itemId of route.core_item_ids_verified ?? []) {
      if (!fullItemCatalogIds.has(itemId)) {
        hardErrors.push({
          code: "broken_reference",
          file: "routes.json",
          subject: `${route.id}.core_item_ids_verified`,
          message: `Rota "${route.id}" cita core item verificado "${itemId}" ausente de items.json/antiques.json.`,
        });
        routeItemsMissingSet.add(itemId);
      }
      const antique = antiqueById.get(itemId);
      if (
        antique &&
        !antique.is_intermediate &&
        hero.allowed_antiques_status === "verified" &&
        Array.isArray(hero.allowed_antiques) &&
        !hero.allowed_antiques.includes(antique.id)
      ) {
        hardErrors.push({
          code: "forbidden_route_antique",
          file: "routes.json",
          subject: `${route.id}.${itemId}`,
          message: `Rota "${route.id}" recomenda antiguidade final "${itemId}" fora de ${hero.id}.allowed_antiques.`,
        });
      }
    }

    for (const ally of [...(route.best_allies ?? []), ...(route.worst_allies ?? [])]) {
      if (!heroById.has(ally.hero_id)) {
        hardErrors.push({
          code: "broken_reference",
          file: "routes.json",
          subject: `${route.id}.allies`,
          message: `Rota "${route.id}" referencia aliado inexistente "${ally.hero_id}".`,
        });
      }
    }

    for (const slot of route.unverified_core_item_slots ?? []) {
      unverifiedCoreIconCount.count += 1;
      knownGaps.push({
        code: "unverified_core_item_icon",
        file: "routes.json",
        subject: `${route.id}.slot_${slot.slot}`,
        message: `Ícone não verificado (${slot.evidence}): ${slot.notes}`,
      });
    }

    if (Array.isArray(route.souvenir_builds)) {
      for (const dup of findDuplicates(route.souvenir_builds.map((sb) => sb.souvenir_id))) {
        hardErrors.push({
          code: "duplicate_id",
          file: "routes.json",
          subject: `${route.id}.souvenir_builds`,
          message: `souvenir_id duplicado "${dup}" em ${route.id}.souvenir_builds.`,
        });
      }

      for (const sb of route.souvenir_builds) {
        const subject = `${route.id}.souvenir_builds.${sb.souvenir_id}`;
        validateVerifiedProvenance(hardErrors, "routes.json", subject, sb.provenance);

        if (!souvenirById.has(sb.souvenir_id) || !heroSouvenirs.has(sb.souvenir_id)) {
          hardErrors.push({
            code: "broken_reference",
            file: "routes.json",
            subject,
            message: `souvenir_build em "${route.id}" cita souvenir_id "${sb.souvenir_id}" inexistente ou ausente em ${hero.id}.known_souvenir_ids.`,
          });
        }

        for (const itemId of sb.core_item_ids_verified ?? []) {
          if (!fullItemCatalogIds.has(itemId)) {
            hardErrors.push({
              code: "broken_reference",
              file: "routes.json",
              subject: `${subject}.core_item_ids_verified`,
              message: `souvenir_build "${sb.souvenir_id}" em "${route.id}" cita core item "${itemId}" ausente de items.json/antiques.json/base_items.`,
            });
          }
        }

        for (const slot of sb.unverified_core_item_slots ?? []) {
          knownGaps.push({
            code: "unverified_core_item_icon",
            file: "routes.json",
            subject: `${subject}.slot_${slot.slot}`,
            message: `Ícone não verificado (${slot.evidence}): ${slot.notes}`,
          });
        }
      }
    }
  }

  // 10. Itens passivos em augments.json ausentes do catálogo local
  const passiveItemsMissingFromCatalog = bundle.augments.passive_or_no_cooldown_items
    .filter((id) => !fullItemCatalogIds.has(id))
    .sort();
  for (const itemId of passiveItemsMissingFromCatalog) {
    knownGaps.push({
      code: "passive_item_missing_from_catalog",
      file: "augments.json",
      subject: itemId,
      message: `Item passivo "${itemId}" listado em augments.json, mas ausente de items.json/antiques.json.`,
    });
  }

  // 11. Heróis sem rota / build empírica
  const heroesWithoutRoutes = bundle.heroes.heroes
    .map((h) => h.id)
    .filter((id) => !routeHeroes.has(id))
    .sort();
  for (const heroId of heroesWithoutRoutes) {
    knownGaps.push({
      code: "hero_without_route",
      file: "routes.json",
      subject: heroId,
      message: `Herói "${heroId}" não possui build empírica verificada no vertical slice.`,
    });
  }

  return {
    patches,
    hardErrors,
    knownGaps,
    summary: {
      hardErrorCount: hardErrors.length,
      knownGapCount: knownGaps.length,
      canonicalHeroCount: bundle.heroes.heroes.length,
      verifiedSliceHeroes: bundle.heroes.heroes
        .filter((h) => isVerifiedStatus(h.provenance?.verification_status))
        .map((h) => h.id)
        .sort(),
      verifiedAntiquePoolHeroes: verifiedAntiquePoolHeroes.sort(),
      reconciledAntiquesCount,
      unverifiedAntiques: unverifiedAntiques.sort(),
      antiquesMissingSlotsOrRoles: antiquesMissingSlotsOrRoles.sort(),
      unverifiedHeroes: unverifiedHeroes.sort(),
      heroesWithUnverifiedAntiquePool: heroesWithUnverifiedAntiquePool.sort(),
      heroesWithUnknownGsiName: heroesWithUnknownGsiName.sort(),
      itemsWithNullCost: itemsWithNullCost.sort(),
      unverifiedCoreItemIconCount: unverifiedCoreIconCount.count,
      routeItemsMissingFromCatalog: Array.from(routeItemsMissingSet).sort(),
      passiveItemsMissingFromCatalog,
      heroesWithoutRoutes,
      filesWithoutVerifiedProvenance,
    },
  };
}

export function formatDataValidationReport(report) {
  const lines = [];
  lines.push("=== Relatório de Validação de Dados v2 (MoM Overlay) ===");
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
    `\nRoster canônico: ${report.summary.canonicalHeroCount} heróis (slice verificado: ${report.summary.verifiedSliceHeroes.join(", ") || "nenhum"})`
  );
  lines.push(
    `Heróis ainda não verificados (${report.summary.unverifiedHeroes.length}): ${report.summary.unverifiedHeroes.join(", ") || "nenhum"}`
  );
  lines.push(
    `Pools allowed_antiques verificados (${report.summary.verifiedAntiquePoolHeroes.length}): ${report.summary.verifiedAntiquePoolHeroes.join(", ") || "nenhum"}`
  );
  lines.push(
    `Heróis com pool allowed_antiques não verificado (${report.summary.heroesWithUnverifiedAntiquePool.length}): ${report.summary.heroesWithUnverifiedAntiquePool.length === 31 ? "todos os 31" : report.summary.heroesWithUnverifiedAntiquePool.join(", ") || "nenhum"}`
  );
  lines.push(
    `Antiguidades reconciliadas: ${report.summary.reconciledAntiquesCount} | não verificadas fora do slice: ${report.summary.unverifiedAntiques.length} (${report.summary.unverifiedAntiques.join(", ") || "nenhuma"}) | sem augment_slots/roles: ${report.summary.antiquesMissingSlotsOrRoles.length}`
  );
  lines.push(
    `Heróis sem gsi_name confirmado (${report.summary.heroesWithUnknownGsiName.length}): ${report.summary.heroesWithUnknownGsiName.join(", ") || "nenhum"}`
  );
  lines.push(
    `Itens normais com cost: null (${report.summary.itemsWithNullCost.length}): ${report.summary.itemsWithNullCost.join(", ") || "nenhum"}`
  );
  lines.push(
    `Slots de core items com unverified_icon: ${report.summary.unverifiedCoreItemIconCount}`
  );
  lines.push(
    `Itens passivos de augments fora do catálogo (${report.summary.passiveItemsMissingFromCatalog.length}): ${report.summary.passiveItemsMissingFromCatalog.join(", ") || "nenhum"}`
  );
  lines.push(
    `Arquivos ainda não verificados integralmente (${report.summary.filesWithoutVerifiedProvenance.length}): ${report.summary.filesWithoutVerifiedProvenance.join(", ") || "nenhum"}`
  );

  if (report.summary.hardErrorCount > 0) {
    lines.push("\nSTATUS: FALHA — corrija os erros estruturais críticos acima.");
  } else if (report.summary.knownGapCount > 0) {
    lines.push(
      `\nSTATUS: 0 erros estruturais críticos, porém ${report.summary.knownGapCount} lacuna(s) aberta(s) — vertical slice parcial, base NÃO concluída integralmente.`
    );
  } else {
    lines.push("\nSTATUS: OK — 0 erros estruturais e 0 lacunas abertas.");
  }

  return lines.join("\n");
}
