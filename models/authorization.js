import { ForbiddenError, ValidationError } from 'errors';
import paywall from 'models/paywall.js';
import availableFeatures from 'models/user-features';
import validator from 'models/validator.js';

function can(user, feature, resource) {
  validateUser(user);
  validateFeature(feature);

  // `review:content` com recurso aceita o próprio dono da matéria mesmo sem a
  // feature (repórter que a criou) — editor/chefe passam pela feature. Sem
  // recurso, comporta-se como as demais: exige a feature.
  if (feature === 'review:content' && resource?.owner_id) {
    return user.id === resource.owner_id || user.features.includes('review:content');
  }

  if (!user.features.includes(feature)) return false;

  switch (feature) {
    case 'update:user':
      return resource?.id && user.id === resource.id;

    case 'update:content':
      return (resource?.owner_id && user.id === resource.owner_id) || user.features.includes('update:content:others');
  }

  if (!resource) return true;

  return false;
}

function filterInput(user, feature, input, target) {
  validateUser(user);
  validateFeature(feature);
  validateInput(input);

  let filteredInputValues = {};

  if (feature === 'create:session' && can(user, feature)) {
    filteredInputValues = {
      email: input.email,
      password: input.password,
      code: input.code,
    };
  }

  if (feature === 'create:user' && can(user, feature)) {
    filteredInputValues = {
      username: input.username,
      email: input.email,
      password: input.password,
    };
  }

  if (feature === 'update:user' && can(user, feature, target)) {
    filteredInputValues = {
      username: input.username,
      email: input.email,
      password: input.password,
      description: input.description,
      notifications: input.notifications,
    };
  }

  if (feature === 'update:user:others' && can(user, feature)) {
    filteredInputValues = {
      description: input.description,
    };
  }

  if (feature === 'ban:user' && can(user, feature)) {
    filteredInputValues = {
      ban_type: input.ban_type,
    };
  }

  if (feature === 'read:activation_token' && can(user, feature)) {
    filteredInputValues = {
      tokenId: input.token_id,
    };
  }

  if (feature === 'create:content:text_root' && can(user, feature)) {
    filteredInputValues = {
      slug: input.slug,
      title: input.title,
      body: input.body,
      status: input.status,
      type: input.type,
      kind: input.kind,
      hero_image_url: input.hero_image_url,
      hero_image_alt: input.hero_image_alt,
      caption: input.caption,
      credit: input.credit,
      subtitle: input.subtitle,
      summary: input.summary,
      source_url: input.source_url,
      section_id: input.section_id,
      embed_url: input.embed_url,
      variant: input.variant,
      is_live: input.is_live,
      ...(can(user, 'publish:content')
        ? {
            scheduled_at: input.scheduled_at,
            is_breaking: input.is_breaking,
            editorial_priority: input.editorial_priority,
          }
        : {}),
    };
  }

  if (feature === 'create:content:text_child' && can(user, feature)) {
    filteredInputValues = {
      parent_id: input.parent_id,
      slug: input.slug,
      title: input.title,
      body: input.body,
      status: input.status,
      source_url: input.source_url,
    };
  }

  if (feature === 'update:content' && can(user, feature, target)) {
    filteredInputValues = {
      parent_id: input.parent_id,
      slug: input.slug,
      title: input.title,
      body: input.body,
      status: input.status,
      kind: input.kind,
      hero_image_url: input.hero_image_url,
      hero_image_alt: input.hero_image_alt,
      caption: input.caption,
      credit: input.credit,
      subtitle: input.subtitle,
      summary: input.summary,
      source_url: input.source_url,
      section_id: input.section_id,
      embed_url: input.embed_url,
      variant: input.variant,
      is_live: input.is_live,
      ...(can(user, 'publish:content')
        ? {
            scheduled_at: input.scheduled_at,
            is_breaking: input.is_breaking,
            editorial_priority: input.editorial_priority,
          }
        : {}),
    };
  }

  // Force the clean up of "undefined" values
  return JSON.parse(JSON.stringify(filteredInputValues));
}

function filterOutput(user, feature, output, options = {}) {
  validateUser(user);
  validateFeature(feature);
  validateOutput(output);

  let filteredOutputValues = {};

  if (feature === 'read:session' && can(user, feature)) {
    if (user.id && output.user_id && user.id === output.user_id) {
      filteredOutputValues = {
        id: output.id,
        expires_at: output.expires_at,
        created_at: output.created_at,
        updated_at: output.updated_at,
      };
    }
  }

  if (feature === 'create:session' && can(user, feature)) {
    if (user.id && output.user_id && user.id === output.user_id) {
      filteredOutputValues = {
        id: output.id,
        token: output.token,
        expires_at: output.expires_at,
        created_at: output.created_at,
        updated_at: output.updated_at,
      };
    }
  }

  if (feature === 'read:user') {
    filteredOutputValues = {
      id: output.id,
      username: output.username,
      description: output.description,
      features: output.features,
      tabcoins: output.tabcoins,
      tabcash: output.tabcash,
      created_at: output.created_at,
      updated_at: output.updated_at,
    };
  }

  if (feature === 'read:user:self') {
    if (user.id && output.id && user.id === output.id) {
      filteredOutputValues = {
        id: output.id,
        username: output.username,
        email: output.email,
        description: output.description,
        notifications: output.notifications,
        features: output.features,
        tabcoins: output.tabcoins,
        tabcash: output.tabcash,
        created_at: output.created_at,
        updated_at: output.updated_at,
      };
    }
  }

  if (feature === 'read:user:list') {
    filteredOutputValues = output.map((user) => ({
      id: user.id,
      username: user.username,
      description: user.description,
      features: user.features,
      tabcoins: user.tabcoins,
      tabcash: user.tabcash,
      created_at: user.created_at,
      updated_at: user.updated_at,
    }));
  }

  if (feature === 'read:activation_token') {
    filteredOutputValues = {
      id: output.id,
      used: output.used,
      expires_at: output.expires_at,
      created_at: output.created_at,
      updated_at: output.updated_at,
    };
  }

  if (feature === 'read:content') {
    const clonedOutput = { ...output };
    if (!['published', 'corrected'].includes(output.status) && user.id !== output.owner_id) {
      delete clonedOutput.title;
      delete clonedOutput.body;
      delete clonedOutput.slug;
      delete clonedOutput.source_url;
      delete clonedOutput.owner_id;
      delete clonedOutput.owner_username;
      delete clonedOutput.tabcoins;
      delete clonedOutput.tabcoins_credit;
      delete clonedOutput.tabcoins_debit;
      delete clonedOutput.subtitle;
      delete clonedOutput.summary;
      delete clonedOutput.hero_image_url;
      delete clonedOutput.hero_image_alt;
      delete clonedOutput.caption;
      delete clonedOutput.credit;
      delete clonedOutput.section_id;
      delete clonedOutput.kind;
      delete clonedOutput.is_breaking;
      delete clonedOutput.scheduled_at;
      delete clonedOutput.editorial_priority;
      delete clonedOutput.embed_url;
      delete clonedOutput.variant;
    }

    filteredOutputValues = validator(clonedOutput, {
      content: 'required',
    });

    removeEmptyEditorialFieldsRecursively(filteredOutputValues);

    applyPaywall(filteredOutputValues, user, output, options);
  }

  if (feature === 'read:firewall' && can(user, feature)) {
    filteredOutputValues = validator(output, {
      firewall_event: 'required',
    });
    filteredOutputValues.events.forEach((event) => delete event.originator_ip);
    filteredOutputValues.affected?.contents?.forEach(removeEmptyEditorialFields);
  }

  if (feature === 'read:content:tabcoins') {
    filteredOutputValues = validator(output, {
      tabcoins: 'required',
      tabcoins_credit: 'required',
      tabcoins_debit: 'required',
    });
  }

  if (feature === 'read:content:list') {
    filteredOutputValues = output.map((content) => {
      const filteredContent = validator(content, {
        content: 'required',
      });

      removeEmptyEditorialFieldsRecursively(filteredContent);

      applyPaywall(filteredContent, user, content, options);

      return filteredContent;
    });
  }

  if (feature === 'read:recovery_token') {
    filteredOutputValues = validator(
      {
        used: output.used,
        expires_at: output.expires_at,
        created_at: output.created_at,
        updated_at: output.updated_at,
      },
      {
        used: 'required',
        expires_at: 'required',
        created_at: 'required',
        updated_at: 'required',
      },
    );
  }

  if (feature === 'read:email_confirmation_token') {
    filteredOutputValues = validator(output, {
      id: 'required',
      used: 'required',
      expires_at: 'required',
      created_at: 'required',
      updated_at: 'required',
    });
  }

  if (feature === 'read:ad:list') {
    filteredOutputValues = validator(
      {
        ad_list: output,
      },
      {
        ad_list: 'required',
      },
    ).ad_list;
  }

  // Force the clean up of "undefined" values
  return JSON.parse(JSON.stringify(filteredOutputValues));
}

// Paywall (§9.2): análise publicada sem acesso integral recebe só o preview
// e a marcação `is_premium`, adicionada após o validator (o schema de
// content não muda). Com acesso, nem `body` nem `is_premium` são tocados.
function applyPaywall(filteredContent, user, originalContent, options) {
  if (!paywall.isPremiumContent(originalContent) || paywall.hasFullAccess(user, originalContent, options)) {
    return;
  }

  // Consultas de lista podem excluir `body`; não há o que truncar nelas.
  if (typeof filteredContent.body === 'string') {
    filteredContent.body = paywall.truncateBody(filteredContent.body);
  }

  filteredContent.is_premium = true;
}

function removeEmptyEditorialFields(contentObject) {
  for (const field of [
    'section_id',
    'section_slug',
    'section_name',
    'kind',
    'hero_image_url',
    'hero_image_alt',
    'caption',
    'credit',
    'subtitle',
    'summary',
    'embed_url',
    'variant',
  ]) {
    if (contentObject[field] === null || contentObject[field] === undefined) {
      delete contentObject[field];
    }
  }

  // Campos da fase 1 só aparecem quando divergem do padrão: conteúdo comum
  // não é plantão, não está ao vivo, não tem prioridade editorial e não
  // está agendado.
  if (!contentObject.is_breaking) delete contentObject.is_breaking;
  if (!contentObject.is_live) delete contentObject.is_live;
  if (!contentObject.editorial_priority) delete contentObject.editorial_priority;
  if (!contentObject.scheduled_at) delete contentObject.scheduled_at;

  return contentObject;
}

// Árvores (findTree/children) aninham nós em `children`; o ruling da fase 0B
// (campos editoriais só quando não-nulos) vale para cada nó da árvore.
function removeEmptyEditorialFieldsRecursively(contentObject) {
  removeEmptyEditorialFields(contentObject);

  if (Array.isArray(contentObject.children)) {
    contentObject.children.forEach(removeEmptyEditorialFieldsRecursively);
  }

  return contentObject;
}

function validateUser(user) {
  if (!user) {
    throw new ValidationError({
      message: `Nenhum "user" foi especificado para a ação de autorização.`,
      action: `Contate o suporte informado o campo "errorId".`,
    });
  }

  if (!user.features || !Array.isArray(user.features)) {
    throw new ValidationError({
      message: `"user" não possui "features" ou não é um array.`,
      action: `Contate o suporte informado o campo "errorId".`,
    });
  }
}

function validateFeature(feature) {
  if (!feature) {
    throw new ValidationError({
      message: `Nenhuma "feature" foi especificada para a ação de autorização.`,
      action: `Contate o suporte informado o campo "errorId".`,
    });
  }

  if (!availableFeatures.has(feature)) {
    throw new ValidationError({
      message: `A feature utilizada não está disponível na lista de features existentes.`,
      action: `Contate o suporte informado o campo "errorId".`,
      context: {
        feature: feature,
      },
    });
  }
}

function validateInput(input) {
  if (!input) {
    throw new ValidationError({
      message: `Nenhum "input" foi especificado para a ação de filtro.`,
      action: `Contate o suporte informado o campo "errorId".`,
    });
  }
}

function validateOutput(output) {
  if (!output) {
    throw new ValidationError({
      message: `Nenhum "output" foi especificado para a ação de filtro.`,
      action: `Contate o suporte informado o campo "errorId".`,
    });
  }
}

function canRequest(feature) {
  return function (request, response, next) {
    const userTryingToRequest = request.context.user;

    if (!userTryingToRequest.features.includes(feature)) {
      throw new ForbiddenError({
        message: `Usuário não pode executar esta operação.`,
        action: `Verifique se este usuário possui a feature "${feature}".`,
        errorLocationCode: 'MODEL:AUTHORIZATION:CAN_REQUEST:FEATURE_NOT_FOUND',
      });
    }

    return next();
  };
}

export default Object.freeze({
  can,
  canRequest,
  filterOutput,
  filterInput,
});
