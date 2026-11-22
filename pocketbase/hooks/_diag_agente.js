// NEUTRALIZADO — este arquivo não registra rota.
//
// Foi criado por engano com nome inválido (não pode começar com underscore) e
// travou o pipeline: o pod passou a referenciá-lo e, ao ser removido, o deploy
// falhava com "file not found on pod".
//
// O padrão do Skip Cloud é neutralizar em vez de apagar: o arquivo continua
// existindo, sem nenhum routerAdd. Será removido junto quando o pod atualizar o
// manifesto num próximo deploy.
const NAO_USADO = true
