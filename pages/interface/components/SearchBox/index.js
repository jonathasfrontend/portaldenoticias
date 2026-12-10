import { useRouter } from 'next/router';
import { useRef, useState } from 'react';

import { Box, Button, Heading, IconButton, Overlay, TextInput } from '@/TabNewsUI';
import { SearchIcon, XCircleFillIcon } from '@/TabNewsUI/icons';

export default function useSearchBox() {
  const [isOpen, setIsOpen] = useState(false);
  const buttonRef = useRef();

  function onClickSearchButton(e) {
    buttonRef.current = e.target;
    setIsOpen(true);
  }

  function SearchIconButton({ sx, ...props }) {
    return (
      <IconButton
        aria-label="Pesquisar"
        onClick={onClickSearchButton}
        variant="invisible"
        sx={{
          display: ['flex', , 'none'],
          px: '7px',
          color: 'header.logo',
          '&:hover': {
            color: 'header.text',
            backgroundColor: 'transparent',
          },
          '&:focus-visible': {
            outline: '2px solid #FFF',
          },
          ...sx,
        }}
        icon={SearchIcon}
        size="small"
        {...props}
      />
    );
  }

  function SearchBarButton({ sx, ...props }) {
    return (
      <Button
        onClick={onClickSearchButton}
        alignContent="flex-start"
        sx={{
          display: ['none', , 'flex'],
          width: [, , '200px', '300px'],
          px: '13px',
          color: 'checks.inputPlaceholderText',
          backgroundColor: 'headerSearch.bg',
          borderColor: 'headerSearch.border',
          cursor: 'text',
          '&:focus-visible': {
            outline: '2px solid #FFF !important',
          },
          ...sx,
        }}
        leadingVisual={SearchIcon}
        {...props}>
        Pesquisar
      </Button>
    );
  }

  function SearchBarMenuItem(props) {
    return (
      <Box as="li" role="none" sx={{ listStyle: 'none' }}>
        <Button
          variant="invisible"
          onClick={onClickSearchButton}
          sx={{ width: '100%', justifyContent: 'flex-start' }}
          {...props}>
          <SearchIcon /> Pesquisar
        </Button>
      </Box>
    );
  }

  function SearchBoxOverlay() {
    const router = useRouter();
    const inputRef = useRef(null);
    const [query, setQuery] = useState('');

    const handleClose = () => {
      setIsOpen(false);
      setQuery('');
    };

    function handleSubmit(event) {
      event.preventDefault();

      const trimmedQuery = query.trim();

      if (!trimmedQuery) {
        inputRef.current?.focus();
        return;
      }

      handleClose();
      router.push(`/busca?q=${encodeURIComponent(trimmedQuery)}`);
    }

    if (!isOpen) return null;

    return (
      <Overlay
        returnFocusRef={buttonRef}
        onEscape={handleClose}
        onClickOutside={handleClose}
        aria-label="Buscar no TabNews"
        top={32}
        left={'50vw'}
        anchorSide="inside-center"
        sx={{
          display: 'flex',
          position: 'relative',
          flexDirection: 'column',
          width: '90vw',
          maxWidth: '620px',
          mx: '1px',
          overflow: 'hidden',
          borderStyle: 'solid',
          borderWidth: '1px',
          borderColor: 'border.default',
          backgroundColor: 'canvas.overlay',
          transform: 'translateX(-50%)',
        }}>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', p: 3, pb: 2 }}>
          <Heading sx={{ fontSize: 2, color: 'fg.default' }}>Buscar no TabNews</Heading>
          <IconButton icon={XCircleFillIcon} variant="invisible" aria-label="Fechar busca" onClick={handleClose} />
        </Box>

        <Box as="form" onSubmit={handleSubmit} sx={{ display: 'flex', gap: 2, p: 3, pt: 0 }}>
          <TextInput
            ref={inputRef}
            autoFocus
            type="search"
            name="q"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Título, autor ou editoria"
            aria-label="Termo de busca"
            sx={{ flex: 1 }}
          />
          <Button type="submit" variant="primary" leadingVisual={SearchIcon}>
            Buscar
          </Button>
        </Box>
      </Overlay>
    );
  }

  return {
    onClickSearchButton,
    SearchBarButton,
    SearchBarMenuItem,
    SearchBoxOverlay,
    SearchIconButton,
  };
}
