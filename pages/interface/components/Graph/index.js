import { Loader2 } from 'lucide-react';
import { Fragment, useEffect, useRef, useState } from 'react';
import { Network } from 'vis-network';

import { Link, useTheme } from '@/TabNewsUI';
import { FaPause, FaPlay } from '@/TabNewsUI/icons';
import { Button } from '@/ui/button';
import { Checkbox } from '@/ui/checkbox';
import { Input } from '@/ui/input';
import { Label } from '@/ui/label';
import { Popover, PopoverContent, PopoverTrigger } from '@/ui/popover';
import useUser from 'pages/interface/hooks/useUser';

const border = '2px solid rgba(102, 102, 102, .5)';

function Graph({ title, data, simulationTimeout = 200 }) {
  const containerRef = useRef(null);
  const [network, setNetwork] = useState(null);
  const [isSelected, setIsSelected] = useState(false);
  const [status, setStatus] = useState();
  const [config, setConfig] = useState({
    maxVotes: 300,
    userVotesMin: 1,
    edgeVotesMin: 1,
    nuked: true,
    network: true,
    physics: true,
  });

  const { resolvedColorMode } = useTheme();
  const fontColor = resolvedColorMode === 'dark' ? '#f4f1ed' : '#15110d';

  useEffect(() => {
    if (network || !containerRef.current) return;

    setNetwork(
      new Network(
        containerRef.current,
        {},
        {
          layout: {
            improvedLayout: false,
          },
          physics: {
            maxVelocity: 40,
            minVelocity: 1,
            barnesHut: {
              theta: 0.5,
              gravitationalConstant: -7500,
              centralGravity: 0.3,
              springLength: 5,
              springConstant: 0.03,
              damping: 0.09,
              avoidOverlap: 0,
            },
            stabilization: {
              iterations: 50,
              fit: true,
            },
          },
          locale: 'pt',
          groups: {
            users: { shape: 'icon', icon: { code: '\u{1F464}' } },
            nuked: { shape: 'icon', icon: { code: '\u{1F6AB}' } },
            IPs: { shape: 'icon', icon: { code: '\u{1F310}' } },
          },
          interaction: { hover: true },
        },
      ),
    );
  }, [network]);

  useEffect(() => {
    setStyles(data);
  }, [data]);

  useEffect(() => {
    updateData(network, data, config);
  }, [network, data, config]);

  useEffect(() => {
    network?.setOptions({ nodes: { font: { color: fontColor } } });
  }, [fontColor, network, resolvedColorMode]);

  useEffect(() => {
    if (!network) return;

    const dragEnd = () =>
      setTimeout(
        () =>
          network.setOptions({
            physics: { enabled: config.physics },
          }),
        simulationTimeout,
      );

    const dragStart = () => {
      network.setOptions({
        physics: { enabled: true },
      });
    };

    const hovered = (event) => {
      if (!isSelected) setStatus(getStatusProps(event, network));
    };

    const selectEdge = (event) => {
      setIsSelected(true);
      setStatus(getStatusProps(event, network));
    };

    const deselectEdge = () => {
      setIsSelected(false);
      setStatus(null);
    };

    network.on('dragStart', dragStart);
    network.on('dragEnd', dragEnd);
    network.on('hoverEdge', hovered);
    network.on('hoverNode', hovered);
    network.on('selectEdge', selectEdge);
    network.on('deselectEdge', deselectEdge);

    return () => {
      network.off('dragStart', dragStart);
      network.off('dragEnd', dragEnd);
      network.off('hoverEdge', hovered);
      network.off('hoverNode', hovered);
      network.off('selectEdge', selectEdge);
      network.off('deselectEdge', deselectEdge);
    };
  }, [config, isSelected, network, simulationTimeout]);

  return (
    <div>
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-display text-xl font-semibold tracking-tight">{title}</h2>
        <Menu config={config} setConfig={setConfig} />
      </div>
      <div className="overflow-hidden rounded-md" style={{ border }}>
        <div
          ref={containerRef}
          className="flex h-[70vh] w-full items-center justify-center"
          style={{ borderBottom: border }}>
          <Loader2 className="size-8 animate-spin text-muted-foreground" aria-label="Carregando grafo" />
        </div>
        <StatusBar status={status} />
        <Legend />
      </div>
    </div>
  );
}

export default Graph;

function updateData(network, data, config) {
  if (!network) return;

  const linkedNodes = new Set();
  const removeNodeIds = new Set();
  const addNodes = [];
  const updateNodes = [];
  const updateNodeIds = [];

  let totalVotes = 0;

  const filteredEdges = data.edges.filter((edge) => {
    if (
      (edge.type === 'network' && config.network) ||
      (edge.value >= config.edgeVotesMin && totalVotes < config.maxVotes)
    ) {
      totalVotes += edge.value || 0;
      linkedNodes.add(edge.from);
      linkedNodes.add(edge.to);
      return true;
    }

    return false;
  });

  data.nodes.forEach((node) => {
    if (
      !linkedNodes.has(node.id) ||
      (node.group === 'users' && node.votes < config.userVotesMin) ||
      (node.group === 'nuked' && !config.nuked) ||
      (node.group === 'IPs' && !config.network)
    ) {
      if (network.body.nodes[node.id]) {
        removeNodeIds.add(node.id);
      }
    } else {
      if (!network.body.nodes[node.id]) {
        addNodes.push(node.id);
      }
      updateNodes.push(node);
      updateNodeIds.push(node.id);
    }
  });

  if (!network.body.data.edges.length && !network.body.data.nodes.length) {
    network.setData({ nodes: updateNodes, edges: filteredEdges });
    return;
  }

  network.body.data.nodes.forEach((node) => {
    if (!linkedNodes.has(node.id)) {
      removeNodeIds.add(node.id);
    }
  });

  network.nodesHandler.remove([...removeNodeIds]);
  network.nodesHandler.add(addNodes, true);
  network.nodesHandler.update(updateNodeIds, updateNodes);

  if (
    filteredEdges.length !== network.body.data.edges.length ||
    filteredEdges.some((edge) => !network.body.edges[edge.id])
  ) {
    network.edgesHandler.setData(filteredEdges);
  }

  network.setOptions({
    physics: {
      enabled: config.physics,
    },
  });
}

function setStyles(data) {
  data.edges.forEach((edge) => {
    edge.color = edge.type === 'network' ? 'cyan' : edge.type === 'credit' ? 'green' : 'red';
    if (edge.type !== 'network') edge.arrows = 'to';
  });
  data.nodes.forEach((node) => {
    if (node.group === 'nuked' && node.username) node.label = node.username;
  });
}

function getStatusProps(event, network) {
  const edges =
    event.edges?.map((edgeId) => network.body.edges[edgeId]) ||
    (event.edge && [network.body.edges[event.edge]]) ||
    (event.node && network.body.nodes[event.node]?.edges) ||
    [];

  const userSelected =
    (event.nodes && network.body.nodes[event.nodes[0]]?.options.username) ||
    (event.node && network.body.nodes[event.node]?.options.username) ||
    (event.edge && network.body.edges[event.edge].from.options.username);

  const positiveVoteUsersMap = new Set();
  const negativeVoteUsersMap = new Set();
  const sharedIpsMap = new Map();
  let positives = 0;
  let negatives = 0;

  edges.forEach(({ from, to, options }) => {
    const isSharedIpNode = to.options.group === 'IPs';

    if (isSharedIpNode) {
      const ip = options.to;

      if (!sharedIpsMap.has(ip)) {
        sharedIpsMap.set(ip, new Set());

        to.edges.forEach(({ from: fromNode }) => {
          const username = fromNode.options.username;
          if (username && username !== userSelected) {
            sharedIpsMap.get(ip).add(username);
          }
        });
      }
    } else {
      const fromUsername = from.options.username !== userSelected && from.options.username;
      const toUsername = to.options.username !== userSelected && to.options.username;
      const value = options.value;
      const isPositive = options.color.color === 'green';

      if (isPositive) {
        positives += value;
        if (fromUsername) positiveVoteUsersMap.add(fromUsername);
        if (toUsername) positiveVoteUsersMap.add(toUsername);
      } else {
        negatives += value;
        if (fromUsername) negativeVoteUsersMap.add(fromUsername);
        if (toUsername) negativeVoteUsersMap.add(toUsername);
      }
    }
  });

  return {
    userSelected,
    positiveVoteUsers: [...positiveVoteUsersMap],
    positives,
    negativeVoteUsers: [...negativeVoteUsersMap],
    negatives,
    shared: [...sharedIpsMap.values()],
  };
}

function StatusBar({ status }) {
  return (
    <div
      className="flex min-h-[30px] flex-wrap justify-center gap-x-1 px-2 py-1 text-sm"
      style={{ borderBottom: border }}>
      <DefaultStatusMessage status={status} />
      <UserSelected userSelected={status?.userSelected} />
      <JoinSharedNetworks {...status} />
      <JoinInteractions {...status} />
    </div>
  );
}

function DefaultStatusMessage({ status }) {
  if (status) return null;

  return <span className="text-muted-foreground">Selecione um nó ou aresta</span>;
}

function UserSelected({ userSelected }) {
  if (!userSelected) return null;

  return <Link href={`/${userSelected}`}>{userSelected}&nbsp;</Link>;
}

function JoinSharedNetworks({ userSelected, positives, negatives, shared }) {
  if (!shared) return null;

  return shared.map((sharedFrom, i) => {
    return (
      <Fragment key={i}>
        {userSelected ? <span>compartilha sua rede</span> : <span>Rede compartilhada</span>}
        {sharedFrom.size === 1 && <span>&nbsp;com&nbsp;</span>}
        {sharedFrom.size > 1 && <span>&nbsp;entre&nbsp;</span>}
        <JoinLinksWithCommaOrAnd paths={[...sharedFrom]} />
        {i + 2 < shared.length && <span>,&nbsp;</span>}
        {i + 2 === shared.length && <span>&nbsp;e&nbsp;</span>}
        {i + 1 === shared.length && !!(positives || negatives) && <span>&nbsp;|&nbsp;</span>}
      </Fragment>
    );
  });
}

function JoinLinksWithCommaOrAnd({ paths }) {
  if (!paths?.length) return null;

  return paths.map((path, i) => [
    <Link key={path + i} href={`/${path}`}>
      {path}
    </Link>,
    i + 2 < paths.length && <span key={i}>,&nbsp;</span>,
    i + 2 == paths.length && <span key={i}>&nbsp;e&nbsp;</span>,
  ]);
}

function JoinInteractions({ positives, positiveVoteUsers, negatives, negativeVoteUsers }) {
  if (!positives && !negatives) return null;

  return (
    <>
      {positives > 0 && (
        <span>{`▲ +${positives} TabCoin${positives > 1 ? 's' : ''}${
          positiveVoteUsers.length > 0 ? ' com\xA0' : ''
        }`}</span>
      )}
      <JoinLinksWithCommaOrAnd paths={positiveVoteUsers} />
      {negatives > 0 && (
        <span>{`${positives > 0 ? ' ' : ''}▼ -${negatives} TabCoin${negatives > 1 ? 's' : ''}${
          negativeVoteUsers.length > 0 ? ' com\xA0' : ''
        }`}</span>
      )}
      <JoinLinksWithCommaOrAnd paths={negativeVoteUsers} />
    </>
  );
}

function Menu({ config, setConfig }) {
  const [isOpen, setIsOpen] = useState(false);
  const { user } = useUser();

  return (
    <div className="flex gap-2">
      {user?.features?.includes('update:content:others') && (
        <Popover open={isOpen} onOpenChange={setIsOpen}>
          <PopoverTrigger asChild>
            <Button variant="outline" size="sm">
              Filtros
            </Button>
          </PopoverTrigger>
          <PopoverContent align="end" className="flex w-max max-w-[90vw] flex-col gap-2 p-3">
            <div className="flex items-center gap-2">
              <Label htmlFor="Edges" className="min-w-[170px]">
                Votos computados
              </Label>
              <Input
                type="number"
                className="w-20"
                id="Edges"
                value={config.maxVotes}
                onChange={(e) =>
                  setConfig({
                    ...config,
                    maxVotes: e.target.value > 1 ? (e.target.value > 1000 ? 1000 : e.target.value) : 1,
                  })
                }
              />
            </div>

            <div className="flex items-center gap-2">
              <Label htmlFor="UserVotes" className="min-w-[170px]">
                Votos por usuário (mín.)
              </Label>
              <Input
                type="number"
                className="w-20"
                id="UserVotes"
                value={config.userVotesMin}
                onChange={(e) => setConfig({ ...config, userVotesMin: e.target.value > 1 ? e.target.value : 1 })}
              />
            </div>

            <div className="flex items-center gap-2">
              <Label htmlFor="EdgeVotes" className="min-w-[170px]">
                Votos por aresta (mín.)
              </Label>
              <Input
                type="number"
                className="w-20"
                id="EdgeVotes"
                value={config.edgeVotesMin}
                onChange={(e) => setConfig({ ...config, edgeVotesMin: e.target.value > 1 ? e.target.value : 1 })}
              />
            </div>

            <label className="flex items-center gap-2 pl-1 text-sm">
              <Checkbox
                checked={config.nuked}
                onCheckedChange={(checked) => setConfig({ ...config, nuked: !!checked })}
              />
              <span>Usuários Banidos 🚫</span>
            </label>

            <label className="flex items-center gap-2 pl-1 text-sm">
              <Checkbox
                checked={config.network}
                onCheckedChange={(checked) => setConfig({ ...config, network: !!checked })}
              />
              <span>Redes Compartilhadas 🌐</span>
            </label>
          </PopoverContent>
        </Popover>
      )}
      <Button
        type="button"
        variant="outline"
        size="icon"
        aria-label={config.physics ? 'Pausar simulação' : 'Retomar simulação'}
        onClick={() => setConfig({ ...config, physics: !config.physics })}>
        {config.physics ? <FaPause /> : <FaPlay />}
      </Button>
    </div>
  );
}

function Legend() {
  return (
    <div className="flex min-h-[30px] flex-wrap items-center justify-around gap-2 px-2 py-1 text-sm">
      <div>👤 Usuários Ativos</div>
      <div>🚫 Usuários Banidos</div>
      <div>🌐 Redes Compartilhadas</div>
    </div>
  );
}
