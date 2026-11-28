import People from '../../components/People';
import {getPeopleTeams} from '../../lib/sections';

export default function Page(){return <People teams={getPeopleTeams()}/>;}
