import { useRef, useState } from 'react';
import { fragment, type Mark } from '@/core/between';
import { Icon } from '@/studio/Icons';

type Props = { first: Mark; reply: Mark; invited: boolean; finished: boolean; onOpen: () => void };

export function Share({ first, reply, invited, finished, onOpen }: Props) {
  const panel = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [url, setUrl] = useState('');
  const [both, setBoth] = useState(false);
  const [status, setStatus] = useState('');
  const label = invited ? 'Send reply' : finished ? 'Share' : 'Invite';
  function prepare(complete: boolean) {
    setBoth(complete);
    setStatus('');
    setUrl(location.origin + location.pathname + fragment({ first, reply: complete ? reply : undefined }));
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setStatus('Link copied');
    } catch {
      input.current?.select();
      setStatus('Copy the selected link to share it.');
    }
  }
  return (
    <>
      <button className="bu-invite" disabled={!first.word || (invited && !reply.word)} aria-haspopup="dialog"
        onClick={() => { onOpen(); prepare(invited || finished); panel.current?.showModal(); }}>
        {label} <Icon name="diagonal" size={16} />
      </button>
      <dialog ref={panel} aria-labelledby="share-title" className="bu-share"
        onClick={event => { if (event.target === event.currentTarget) panel.current?.close(); }}>
        <article>
          <div className="bu-row">
            <h2 id="share-title">{both ? (invited ? 'Send your reply' : 'Share your piece') : 'Invite someone'}</h2>
            <button aria-label="Close" onClick={() => panel.current?.close()}><Icon name="close"/></button>
          </div>
          <p>{both ? 'This link opens the finished sculpture with both words and strokes. Send it back so you can both keep it.'
            : 'Send your first word and stroke. Your guest can add a reply and send a new link back to you.'}</p>
          <strong>{first.word}{both ? '  /  ' + reply.word : ''}</strong>
          <input ref={input} readOnly aria-label="Share link" value={url} onFocus={e => e.currentTarget.select()} />
          <small>Anyone with the link can read {both ? 'both words' : 'your word'} and see {both ? 'both strokes' : 'your stroke'}.</small>
          <div className="bu-actions">
            <button className="bu-play" onClick={copy}>Copy link</button>
            {!invited && !finished && reply.word && (
              <button onClick={() => prepare(!both)}>{both ? 'Invite instead' : 'Include both words'}</button>
            )}
          </div>
          <span role="status">{status}</span>
        </article>
      </dialog>
    </>
  );
}
