import { Link, Pagination, PastTime, SkeletonLoader } from '@/TabNewsUI';

export default function UserListPaginated({ userList, pagination }) {
  const listNumberStart = pagination.perPage * (pagination.currentPage - 1) + 1;

  return (
    <>
      {userList?.length ? (
        <UserList userList={userList} listNumberStart={listNumberStart} />
      ) : (
        <UserListLoading pagination={pagination} />
      )}

      <Pagination {...pagination} />
    </>
  );
}

function UserList({ userList, listNumberStart }) {
  return (
    <ol className="m-0 grid list-decimal gap-2 p-0 pl-6" key={`user-list-${listNumberStart}`} start={listNumberStart}>
      {userList.map((userObject) => (
        <UserListItem key={userObject.id} user={userObject} />
      ))}
    </ol>
  );
}

function UserListItem({ user }) {
  function getTabCoinsText(count) {
    return count > 1 || count < -1 ? `${count} tabcoins` : `${count} tabcoin`;
  }

  function formatUpdatedAt(date) {
    return `Atualizado há ${date}`;
  }

  return (
    <li className="py-1">
      <div className="break-words">
        <Link className="font-semibold text-foreground hover:underline" href={`/${user.username}`}>
          {user.username}
          {user.features.includes('nuked') && (
            <span className="ml-2 inline-flex rounded-full bg-destructive/10 px-2 py-0.5 text-xs font-medium text-destructive">
              nuked
            </span>
          )}
        </Link>
      </div>
      {user.description && <p className="m-0 overflow-auto text-sm italic text-muted-foreground">{user.description}</p>}
      <div className="flex flex-wrap gap-2 text-xs text-muted-foreground">
        <PastTime formatText={formatUpdatedAt} direction="ne" date={user.updated_at} />
        <span>·</span>
        <span>{getTabCoinsText(user.tabcoins)}</span>
        <span>·</span>
        <span>{user.tabcash} tabcash</span>
      </div>
    </li>
  );
}

function UserListLoading({ pagination }) {
  const itemHeightRem = 3.13;
  const listHeightRem = itemHeightRem * pagination.perPage;

  return (
    <SkeletonLoader
      title="Carregando usuários..."
      style={{ height: `${listHeightRem}rem`, width: '100%' }}
      uniqueKey="user-list-loading">
      {Array.from({ length: pagination.perPage }).map((_, i) => (
        <UserListItemLoading key={i} index={i} />
      ))}
    </SkeletonLoader>
  );
}

function UserListItemLoading({ index }) {
  const spaceBetweenItems = 9;
  const spaceBetweenRows = 8;
  const textHeight = 16;
  const usernameY = index * (textHeight + spaceBetweenItems) * 2 + 4;

  return (
    <>
      <rect x="28" y={usernameY} rx="5" ry="5" width="140" height={textHeight} />
      <rect x="28" y={usernameY + spaceBetweenRows + textHeight} rx="5" ry="5" width="240" height="12" />
    </>
  );
}
