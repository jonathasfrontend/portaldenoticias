import { useRouter } from 'next/router';
import { useRevalidate } from 'next-swr';
import { useEffect, useState } from 'react';
import { useReward } from 'react-rewards';

import { TabCoinBalanceTooltip, Tooltip } from '@/TabNewsUI';
import { ChevronDownIcon, ChevronUpIcon } from '@/TabNewsUI/icons';
import { createErrorMessage, useUser } from 'pages/interface';

export default function TabCoinButtons({ content }) {
  if (content?.status !== 'published') {
    return <DisabledButtons />;
  }

  return <ActiveButtons content={content} />;
}

function ActiveButtons({ content }) {
  const router = useRouter();
  const { user, isLoading, fetchUser } = useUser();

  const [contentObject, setContentObject] = useRevalidate(content);
  const [isPosting, setIsPosting] = useState(false);

  useEffect(() => {
    setContentObject(content);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [content.id]);

  const { reward: rewardCredit, isAnimating: isAnimatingCredit } = useReward(`reward-${contentObject.id}`, 'confetti', {
    position: 'absolute',
    lifetime: 100,
    decay: 0.9,
    spread: 60,
    elementCount: 100,
  });

  const { reward: rewardDebit, isAnimating: isAnimatingDebit } = useReward(`reward-${contentObject.id}`, 'emoji', {
    position: 'absolute',
    lifetime: 100,
    angle: 90,
    startVelocity: 10,
    decay: 0.94,
    spread: 60,
    elementCount: 4,
    emoji: ['💩'],
  });

  async function transactTabCoin(transactionType) {
    setIsPosting(true);

    if (!user && !isLoading) {
      router.push(`/login?redirect=${router.asPath}`);
      return;
    }

    try {
      const response = await fetch(`/api/v1/contents/${contentObject.owner_username}/${contentObject.slug}/tabcoins`, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          transaction_type: transactionType,
        }),
      });

      const responseBody = await response.json();

      if (response.status === 201) {
        fetchUser();
        setContentObject({ ...contentObject, ...responseBody });
        setIsPosting(false);
        if (transactionType === 'credit') {
          rewardCredit();
        }

        if (transactionType === 'debit') {
          rewardDebit();
        }
        return;
      }

      alert(
        createErrorMessage(responseBody, {
          omitErrorId: response.status == 422,
        }),
      );

      setIsPosting(false);
    } catch (error) {
      setIsPosting(false);
    }
  }

  const isInAction = isPosting || isAnimatingCredit || isAnimatingDebit;

  return (
    <div className="flex flex-col items-center">
      <Tooltip text="Achei relevante" direction="ne">
        <button
          type="button"
          aria-label="Creditar TabCoin"
          className="inline-flex items-center justify-center rounded-full p-1 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground disabled:opacity-50"
          onClick={() => transactTabCoin('credit')}
          disabled={isInAction}>
          <ChevronUpIcon size={16} />
        </button>
      </Tooltip>
      <TabCoinBalanceTooltip direction="ne" credit={contentObject.tabcoins_credit} debit={contentObject.tabcoins_debit}>
        <div className="my-1 py-1 text-center text-xs font-bold tabular-nums text-primary">
          <div id={`reward-${contentObject.id}`} style={{ marginLeft: '-10px' }} aria-hidden></div>
          {contentObject.tabcoins}
        </div>
      </TabCoinBalanceTooltip>
      <Tooltip text="Não achei relevante" direction="ne">
        <button
          type="button"
          aria-label="Debitar TabCoin"
          className="mb-2 inline-flex items-center justify-center rounded-full p-1 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground disabled:opacity-50"
          onClick={() => transactTabCoin('debit')}
          disabled={isInAction}>
          <ChevronDownIcon size={16} />
        </button>
      </Tooltip>
    </div>
  );
}

function DisabledButtons() {
  return (
    <div className="mt-1 mb-2 flex flex-col gap-4 text-muted-foreground/40">
      <ChevronUpIcon size={16} />
      <ChevronDownIcon size={16} />
    </div>
  );
}
