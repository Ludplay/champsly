import { Sequelize } from 'sequelize';
import initTournamentModel, { Tournament } from '../../src/infra/db/models/tournament';
import initMatchModel, { Match } from '../../src/infra/db/models/match';
import initGroupModel, { Group } from '../../src/infra/db/models/group';
import initPhaseModel, { Phase } from '../../src/infra/db/models/phase';
import initPlayerModel, { Player } from '../../src/infra/db/models/player';
import initUserModel, { User } from '../../src/infra/db/models/user';
import initRefreshTokenModel, { RefreshToken } from '../../src/infra/db/models/refresh-token';

// Models need an initialized Sequelize instance to be built, but build() never opens a connection.
const offlineSequelize = new Sequelize({ dialect: 'postgres', logging: false });

initTournamentModel(offlineSequelize);
initMatchModel(offlineSequelize);
initGroupModel(offlineSequelize);
initPhaseModel(offlineSequelize);
initPlayerModel(offlineSequelize);
initUserModel(offlineSequelize);
initRefreshTokenModel(offlineSequelize);

export { Tournament, Match, Group, Phase, Player, User, RefreshToken };
