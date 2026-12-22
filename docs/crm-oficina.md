# TPC Performance · Orçamentos e agenda da oficina

## Início e indicadores

A entrada padrão de administradores e equipe é [Início](http://localhost:3010/admin/resumo). Os clientes continuam no painel de pontos. Um endereço específico solicitado antes do login tem preferência sobre a entrada padrão.

- Escolha **Este mês**, **Últimos 7 dias** ou **Últimos 30 dias**. O intervalo inclui hoje no fuso de São Paulo. A comparação considera a mesma quantidade de dias imediatamente anteriores. O dia atual ainda está em andamento.
- Selecione um indicador para ver o acumulado por dia. Use as setas, o ponteiro ou toque no gráfico para consultar uma data. Se o total anterior for zero, o painel evita calcular um percentual de crescimento.
- **Novos leads** conta entradas por data de criação. **Orçamentos** conta a primeira emissão por oportunidade. Revisões não aumentam esse total.
- **Vendas ganhas** usa a data do aceite. **Valor vendido** soma os valores das propostas aceitas, já com os descontos. O recebimento não é controlado por esse indicador.
- O funil mostra as oportunidades abertas agora. A triagem mostra os leads em estado novo. Em **Pendências**, abra um grupo e escolha a ficha. A última versão do orçamento determina se ele exige aprovação, revisão ou envio. **Propostas a acompanhar** reúne propostas enviadas e negociações em curso.
- **Oficina hoje** mostra até cinco visitas e a contagem completa por situação. A fila respeita o modo escolhido na agenda. **Novo** permite abrir uma oportunidade, prever uma visita para hoje ou registrar uma chegada.
- A página se atualiza a cada 30 segundos enquanto estiver visível e sem uma lista de pendências ou ficha aberta. Fechar uma ficha solicita novos dados.
- A [migração do resumo](../packages/db/prisma/migrations/20261218_crm_overview/migration.sql) indexa os eventos de venda e as emissões de orçamento por data.

## Acesso e configuração inicial

A equipe entra pelo painel, em **Admin → Oportunidades → Funil comercial**. A aba de triagem mantém a fila de leads. A agenda está no menu **CRM → Agenda da oficina**.

Um administrador com perfil `ADMIN` abre **Equipe**, escolhe a conta de Thomas e marca uma ou mais contas da secretaria. A API verifica se as contas estão ativas e impede que o mesmo usuário ocupe os dois papéis. A equipe pode atender e agendar antes dessa configuração. A emissão de propostas fica restrita aos usuários vinculados. Cada alteração gera uma revisão dos vínculos com autor e horário.

## Como atender

1. Na ficha do lead, use **Abrir no funil comercial**. Para contatos do WhatsApp ou do balcão, escolha **Nova oportunidade**. E-mail e telefone são opcionais e independentes no funil, na nova visita e na chegada sem reserva. Ao abrir uma oportunidade a partir de um lead, os dois campos vêm preenchidos quando disponíveis. Abra **Veículo** para selecionar marca, modelo e ano pelo catálogo da Garagem. Para um veículo fora da lista, use a opção de digitação manual. Clique em **Confirmar veículo** para atualizar o resumo na ficha. **Cancelar** ou Esc descarta as alterações da janela e mantém a seleção anterior. O ano deve estar entre 1980 e o próximo ano.

Em **Cliente**, digite pelo menos duas letras do nome ou sobrenome. A busca ignora acentos e diferenças de maiúsculas. Mostra até dez sugestões da Garagem e do CRM. Confira os contatos para distinguir homônimos e selecione com um toque ou com as setas e Enter. Esc fecha a lista e mantém o nome digitado. Para um cliente novo, continue o preenchimento manual. Quando não há telefone nem e-mail, a sugestão identifica a ficha pelo veículo e consulta apenas aquele atendimento.

Ao selecionar o cliente, confira os contatos e o veículo sugerido. Se houver vários carros, abra **Veículo** para escolher um ou adicionar outro. Também é possível buscar pela placa completa, pelo telefone com DDD ou pelo e-mail. A busca usa o endereço de e-mail completo e ignora diferenças entre maiúsculas e minúsculas. Se houver um único cadastro compatível na Garagem ou nas oportunidades anteriores, o CRM preenche nome, telefone, e-mail, marca, modelo e ano disponíveis. Para vários veículos do mesmo cliente, a busca por telefone ou e-mail antecipa os dados de contato comuns. Em **Veículo**, selecione o carro pelo modelo, ano e placa e clique em **Confirmar veículo**. Reabra o campo para trocar de carro. Para outro carro, use **Adicionar novo veículo** na mesma janela. Se houver mais de um cliente, confira o nome. A placa é opcional. O carro novo fica disponível nas próximas consultas quando a oportunidade ou visita for salva. Cancelar a janela preserva a seleção anterior. Se o telefone ou o e-mail for compartilhado ou houver divergência com o formulário, confira o cliente antes de escolher. **Desfazer preenchimento** remove as sugestões e preserva os campos editados. A placa é opcional e aparece no formato antigo (`ABC-1234`) ou Mercosul (`ABC1D23`) na ficha, no funil e na agenda. Esses dados pertencem à oportunidade e não criam um carro na conta do cliente. Em uma nova consulta do mesmo lead, o CRM abre a oportunidade já criada.
2. Envie o pedido para a secretaria em **Solicitar orçamento**. As instruções aparecem no histórico e o atendimento fica no filtro **Sob minha responsabilidade** da pessoa escolhida.
3. A secretaria informa o escopo, o preço em reais e o desconto em reais. Marque **Serviço especial** quando necessário. Se o cadastro da oportunidade já indica serviço especial, a aprovação é obrigatória em todas as versões.
4. Uma proposta comum fica liberada imediatamente. Havendo desconto ou serviço especial, Thomas pode aprovar ou recusar em **Aguardando aprovação**. Se ele já autorizou por fora, a secretaria descreve como e quando recebeu a autorização e confirma a versão. O registro identifica quem fez a declaração. Uma revisão exige nova decisão se ainda houver exceção.
5. Use **Copiar orçamento**, envie pelo WhatsApp compartilhado da TPC e registre o envio. O texto copiado contém apenas a proposta. A conversa com o cliente continua no aplicativo do WhatsApp. A integração automática deste módulo cobre apenas o aviso interno de autorização externa.
6. Registre o aceite do cliente para marcar a venda como ganha. A liberação interna, a situação da proposta e o estado da agenda são exibidos separadamente. A conclusão do atendimento da oficina permanece independente.
7. A validade do orçamento é opcional e vale até o fim do dia informado no fuso da oficina. Um orçamento vencido exige nova versão para envio e aceite. Uma revisão substitui a versão anterior e preserva suas datas de envio, aceite e recusa. Revise uma venda aceita antes de reservar a visita.
8. Orçamentos antigos com evidência insuficiente ficam a conferir. A equipe comercial pode confirmar a situação atual com uma justificativa, quando houver liberação interna válida. Nenhuma reserva é gerada por essa conferência.
9. Encerre uma oportunidade com um motivo estruturado. Se escolher Outro, informe o detalhe. Uma reabertura mantém o motivo, autor e data da perda e retoma a etapa anterior quando conhecida.

## Integração entre funil e agenda

- Informe a modalidade **Presencial** ou **Por arquivo** na criação ou na triagem. Os serviços por arquivo têm progresso próprio — aguardando arquivo, recebido, em análise e entregue. A entrega exige o aceite vigente. Registros por arquivo ficam fora da agenda e da fila de reservas presenciais.
- A fila **Prontos para agendar** mostra oportunidades presenciais com aceite e liberação válidos, interesse confirmado e nenhuma visita ativa ou concluída. A etapa comercial Ganho representa o aceite; a execução da oficina continua em aberto até o atendimento.
- Use **Reservar visita** no cartão. A ficha já traz cliente, veículo, serviço e orçamento aceito. A duração inicia em 60 minutos e é ajustável. Escolha data, técnico opcional, horário opcional e situação Em confirmação ou Confirmada.
- Horários definidos são verificados novamente ao reservar. Reservas em confirmação também ocupam o horário. Um mesmo técnico não recebe duas reservas sobrepostas; quando não há técnico definido, o horário fica indisponível para outra reserva sobreposta. Os horários sugeridos consideram os intervalos de 08h às 12h e 13h às 18h, com possibilidade de digitação de outro horário. Visitas sem horário fixo seguem a fila presencial.
- Quando uma reserva é cancelada, registre o motivo e se ainda há interesse. Essa indicação controla o retorno à fila. É possível confirmar o interesse depois pelo histórico da oportunidade. O cancelamento anterior permanece no histórico.
- Os pedidos do painel de pontos são exibidos por período para consulta. A reserva comercial não altera a carteira, os pedidos ou a capacidade do painel de pontos.

## Fila do dia

- A agenda lista visitas em confirmação, previstas, na fila, em atendimento e concluídas. A confirmação de uma visita não cria outra reserva.
- **Nova visita** cria uma oportunidade para a data selecionada com horário opcional, inclusive para avaliação antes do orçamento. Se a oportunidade já existe, abra sua ficha para evitar duplicidade.
- **Chegada sem reserva** abre uma oportunidade e coloca o veículo na fila de hoje. Para uma visita prevista, abra a ficha dela e registre a chegada.
- Em **Por chegada**, a fila segue o horário real de chegada. Em **Prioridade primeiro**, os veículos com justificativa aparecem antes dos demais. Dentro de cada grupo vale a ordem de chegada. A troca preserva os registros e a equipe pode remover a prioridade. A regra é compartilhada por data.
- A equipe escolhe o veículo e o técnico ao iniciar o atendimento. A agenda se atualiza a cada 30 segundos quando está visível e sem ficha aberta. Os horários seguem Panambi, no fuso de São Paulo.

## Conversas e visões pessoais (Sprint 5)

- No funil, abra **Conversa** em uma oportunidade ou na ficha para consultar o histórico. Registre mensagens recebidas, respostas humanas, respostas automáticas já realizadas e notas internas. Cada registro guarda horário, canal e autoria. Se a oportunidade veio do formulário da landing, a mensagem inicial e a resposta registrada na triagem aparecem no mesmo histórico.
- **A responder** reúne mensagens recebidas desde a última resposta humana. Uma nota interna ou resposta automática mantém a pendência. Marque **Aguardar decisão do cliente** ao registrar uma resposta efetivamente realizada que solicita retorno. No seletor **Fila**, escolha **Aguardando cliente** e abra **Filtros** para consultar os períodos de 24 e 48 horas corridas. Uma nova mensagem interrompe a espera.
- Resolva a conversa quando o atendimento terminar. Uma nova mensagem recebida reabre a conversa. A resolução da conversa é independente da etapa comercial.
- **Quadro** e **Lista** compartilham a consulta paginada e os filtros atuais. O seletor **Fila** reúne conversas, retornos e operação. Abra **Filtros** para ajustar responsável, ordenação, prazo de espera e critérios comerciais, e confirme em **Aplicar filtros**. Em **Visões salvas**, escolha **Salvar visão atual** para guardar a busca, os filtros, a fila, a ordenação e o formato por usuário. A última visão selecionada restaura seus critérios ao abrir o funil sem um link específico. Para alterar ou remover uma visão, selecione-a e escolha **Salvar ou gerenciar visão** no mesmo menu.
- A [migração de conversas e visões pessoais](../packages/db/prisma/migrations/20261221_crm_workspace_conversations_views/migration.sql) cria as três tabelas e os índices correspondentes. A verificação de acesso é executada em cada consulta, inclusive ao carregar uma visão.
- Nesta sprint, o histórico é alimentado pela equipe e pelo formulário já integrado. O envio e recebimento pela API de WhatsApp e o processamento pela IA dependem da integração dos canais. A prévia utiliza registros fictícios.

## Ativação do aviso pessoal

Só o servidor acessa as credenciais. O envio permanece desligado por padrão. A [referência oficial da Meta para envio com modelo](https://www.postman.com/meta/whatsapp-business-platform/request/o65u5m5/send-message-template-text) descreve o endpoint utilizado pelo [processador de avisos](../apps/api/src/lib/crm-alerts.ts).

| Variável no ambiente da API | Valor |
| --- | --- |
| `CRM_WHATSAPP_ENABLED` | Manter `false` até validar a configuração. Ativar com `true` e reiniciar a API. |
| `WHATSAPP_API_KEY` | Token da conta empresarial da TPC, no gerenciador de segredos. |
| `CRM_WHATSAPP_VERSION` | Versão da Graph API definida para o aplicativo Meta, no formato `vN.N`. |
| `CRM_WHATSAPP_PHONE_NUMBER_ID` | Identificador do número empresarial compartilhado. |
| `CRM_WHATSAPP_THOMAS_TO` | WhatsApp pessoal do Thomas com país e DDD, apenas dígitos. |
| `CRM_WHATSAPP_TEMPLATE` | Nome do modelo aprovado, idioma `pt_BR`, com sete parâmetros de texto no corpo. |

Modelo sugerido para submissão à Meta

> Thomas, {{1}} registrou sua autorização externa para a oportunidade {{2}}, orçamento v{{3}}. Total de R$ {{4}}, com desconto de R$ {{5}}. Serviço especial · {{6}}. Justificativa · {{7}}. Confira o histórico no CRM.

A justificativa segue para o WhatsApp pessoal. Evite inserir dados de clientes nesse campo. Antes da ativação, confira o destinatário e a fila pendente. **Os avisos anteriores em fila também serão processados ao habilitar o envio.** Um identificador do provedor registra aceite da mensagem. A entrega no aparelho não é verificada nesta versão. Em falha ou resultado incerto, confirme com Thomas. O processador tenta novamente em caso de limite de requisições, sem repetir automaticamente uma operação de resultado incerto.

## Validação técnica

O esquema está em [20261218_crm](../packages/db/prisma/migrations/20261218_crm/migration.sql). A [migração de contatos opcionais](../packages/db/prisma/migrations/20261218_crm_optional_contacts/migration.sql) separa e-mail e telefone. A [migração de veículos](../packages/db/prisma/migrations/20261218_crm_vehicle_fields/migration.sql) adiciona marca, modelo e ano sem alterar as descrições anteriores. A [migração da placa](../packages/db/prisma/migrations/20261218_crm_vehicle_plate/migration.sql) permite guardar a placa em maiúsculas, sem hífen e sem exigir exclusividade por veículo. A [migração da consulta por placa](../packages/db/prisma/migrations/20261219_crm_plate_lookup/migration.sql) indexa as duas tabelas. A [migração da consulta por telefone](../packages/db/prisma/migrations/20261218_crm_phone_lookup/migration.sql) indexa os números sem pontuação, sem modificar os contatos salvos. A [migração da consulta por e-mail](../packages/db/prisma/migrations/20261219_crm_email_lookup/migration.sql) indexa os endereços normalizados sem alterar os cadastros. A [migração da busca por nome](../packages/db/prisma/migrations/20261218_crm_name_lookup/migration.sql) cria índices GIN para os prefixos de nome e sobrenome. As migrações foram aplicadas por SQL transacional no PostgreSQL local da oficina. A configuração por usuário não altera as funções de autenticação do painel.

- Execute `pnpm --filter @tpc/web test` para testar a ordenação da fila.
- Para incluir o teste integrado da API, defina `CRM_TEST_URL` apontando para um schema PostgreSQL novo, exclusivo e descartável com prefixo `crm_qa_`. Inicialize o schema com Prisma e execute `pnpm --filter @tpc/api exec vitest run`. O teste cria usuários e propostas nesse schema e substitui o transporte do WhatsApp por uma simulação.
- Em homologação, valide contas individuais via Clerk e o modelo do WhatsApp em ambiente de testes antes da ativação. A confirmação física da mensagem e a sincronização entre computadores reais permanecem pendentes.
