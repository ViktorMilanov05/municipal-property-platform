import { Link } from 'react-router-dom';
import mark from '../mark.svg';

export default function Brand() {
  return <Link className="wordmark" to="/" aria-label="Sofia Municipal Properties home">
    <img src={mark} alt="" width="33" height="32"/>
    <strong>Sofia</strong>
    <span>Municipal Properties</span>
  </Link>;
}
