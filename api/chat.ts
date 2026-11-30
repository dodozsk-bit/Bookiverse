import { createTrialChatHandler } from '../server/trialChat.ts';
import { trialChatServices } from '../server/trialChatServices.ts';

export default { fetch: createTrialChatHandler(trialChatServices) };
