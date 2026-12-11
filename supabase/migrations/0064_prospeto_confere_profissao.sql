-- A IA diz se o perfil é mesmo da profissão que o Bruno indicou ao colar
-- (ex.: colou «nutricionista» mas o perfil é de tecnologia). Falso → aviso na
-- lista e nota mais baixa; a mensagem fala do que a pessoa faz de facto.
alter table public.instagram_prospetos add column if not exists profissao_confere boolean;
