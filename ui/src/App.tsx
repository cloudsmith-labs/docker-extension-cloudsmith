import HelpOutline from "@mui/icons-material/HelpOutline";
import Sync from "@mui/icons-material/Sync";
import {
  Alert,
  Box,
  Button,
  Checkbox,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  LinearProgress,
  Stack,
  Switch,
  Tab,
  Tabs,
  TextField,
  Typography,
} from "@mui/material";
import { useCallback, useEffect, useRef, useState } from "react";
import { client, copyToClipboard, openExternal } from "./desktop";
import { Images } from "./Images";
import { Logo } from "./Logo";
import { type Image, listImages, type Repository, registry, SyncError } from "./packages";
import { nextSettings, parseSettings, type Settings, savedKeyFor } from "./settings";

const demo = import.meta.env.DEV && !client && location.search === "?demo";

function loadSettings(): Settings {
  if (demo) return { ...parseSettings(null), workspace: "isc", repository: "docker" };
  try {
    return parseSettings(localStorage.getItem(registry));
  } catch {
    return parseSettings(null);
  }
}

function Help({ onClose }: { onClose: () => void }) {
  const login = `docker login ${registry}`;
  const pull = `docker pull ${registry}/organization/repository/image:latest`;
  return (
    <Dialog open onClose={onClose} aria-labelledby="help-title" fullWidth>
      <DialogTitle id="help-title">Cloudsmith for Docker Desktop</DialogTitle>
      <DialogContent>
        <Stack spacing={1.5} sx={{ overflowWrap: "anywhere" }}>
          <Typography variant="subtitle1">Set up a repository</Typography>
          <Typography variant="body2">
            In Config, enter your organization (workspace) and repository slugs, then select Sync
            images. Private repositories need an API key with read access. Docker Desktop can
            remember one key in the extension’s local storage.
          </Typography>
          <Typography variant="subtitle1">Sign in for private pulls</Typography>
          <Typography variant="body2">
            Docker uses a separate registry login. Run this command in a terminal. For an
            entitlement token, enter <code>ORGANIZATION/REPOSITORY</code> as the username and the
            token as the password. See Set Me Up in your Cloudsmith repository for other sign-in
            options.
          </Typography>
          <Box component="code">{login}</Box>
          <Button size="small" sx={{ alignSelf: "start" }} onClick={() => copyToClipboard(login)}>
            Copy login command
          </Button>
          <Typography variant="subtitle1">Pull an image</Typography>
          <Typography variant="body2">
            Select Pull in Images, or click a pull reference to copy it for the Docker CLI. Replace
            the example reference below with the one you copied.
          </Typography>
          <Box component="code">{pull}</Box>
          <Button size="small" sx={{ alignSelf: "start" }} onClick={() => copyToClipboard(pull)}>
            Copy example
          </Button>
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={() => openExternal("https://docs.cloudsmith.com/formats/docker-registry")}>
          Registry guide ↗
        </Button>
        <Button onClick={onClose}>Close</Button>
      </DialogActions>
    </Dialog>
  );
}

export function App() {
  const [saved, setSaved] = useState(loadSettings);
  const startup = useRef<Settings | undefined>(saved);
  const [repo, setRepo] = useState<Repository>({
    workspace: saved.workspace,
    repository: saved.repository,
  });
  const [apiKey, setApiKey] = useState("");
  const [remember, setRemember] = useState(false);
  const [images, setImages] = useState<Image[] | undefined>(saved.cache);
  const [cached, setCached] = useState(!!saved.cache);
  const [request, setRequest] = useState<AbortController>();
  const [page, setPage] = useState(0);
  const [error, setError] = useState("");
  const [warning, setWarning] = useState("");
  const [help, setHelp] = useState(false);
  const [tab, setTab] = useState(saved.workspace && saved.repository ? "images" : "config");
  const savedKey = savedKeyFor(repo, saved.creds);

  const save = useCallback((settings: Settings) => {
    setSaved(settings);
    if (demo) return;
    try {
      setWarning("");
      try {
        localStorage.setItem(registry, JSON.stringify(settings));
      } catch {
        // A large repository must never prevent saving settings or forgetting a key.
        localStorage.setItem(registry, JSON.stringify({ ...settings, cache: undefined }));
        setWarning("Couldn’t save this image list for offline use. Your settings are saved.");
      }
    } catch {
      setWarning("Couldn’t update local storage. Previous settings may return on reload.");
    }
  }, []);

  const sync = useCallback(
    async (source: Settings, key: string, manual: boolean) => {
      const controller = new AbortController();
      setRequest(controller);
      setError("");
      try {
        const result = await listImages(source, key, controller.signal, setPage);
        controller.signal.throwIfAborted();
        const reusable = key === savedKeyFor(source, source.creds);
        save({ ...source, cache: client && reusable ? result : undefined });
        if (reusable) {
          setApiKey("");
          setRemember(false);
        }
        setCached(false);
        setImages(result);
        if (manual) setTab("images");
      } catch (error) {
        if (!controller.signal.aborted) {
          setError(
            error instanceof SyncError
              ? error.message
              : "Couldn't reach Cloudsmith. Check your connection and try again.",
          );
        }
      } finally {
        setRequest(undefined);
      }
    },
    [save],
  );

  useEffect(() => {
    const initial = startup.current;
    startup.current = undefined;
    if (initial?.workspace && initial.repository && (!initial.cache || navigator.onLine)) {
      void sync(initial, savedKeyFor(initial, initial.creds), false);
    }
  }, [sync]);

  function editRepository(next: Repository) {
    if (images) {
      setApiKey("");
      setRemember(false);
    }
    setRepo(next);
    setImages(undefined);
    setError("");
  }

  return (
    <Stack
      component="main"
      spacing={2}
      sx={{ p: { xs: 2, sm: 3 }, maxWidth: 1440, mx: "auto", "--toolbar-height": "56px" }}
    >
      <Stack
        component="header"
        direction="row"
        alignItems="center"
        gap={1}
        flexWrap="wrap"
        sx={{
          position: "sticky",
          top: 0,
          zIndex: 3,
          bgcolor: "background.default",
          height: "var(--toolbar-height)",
          mt: -1,
        }}
      >
        <Box
          component="h1"
          sx={{
            display: "flex",
            m: 0,
            mr: "auto",
            "& svg": { width: { xs: "min(34vw, 164px)", sm: 164 } },
          }}
        >
          <Logo />
        </Box>
        {request ? (
          <Button key="cancel" variant="outlined" onClick={() => request.abort()}>
            Cancel · Page {page}
          </Button>
        ) : (
          <Button
            type="submit"
            form="config"
            variant="contained"
            disableElevation
            startIcon={<Sync />}
            sx={{
              "@media (max-width: 425px)": { px: 1, "& .MuiButton-startIcon": { display: "none" } },
            }}
            disabled={!repo.workspace || !repo.repository}
          >
            Sync images
          </Button>
        )}
        <Button
          size="small"
          startIcon={<HelpOutline />}
          aria-label="Help"
          sx={{
            "@media (max-width: 480px)": {
              minWidth: 32,
              "& .MuiButton-startIcon": { m: 0 },
              "& .MuiButton-startIcon svg": { fontSize: 20 },
            },
          }}
          aria-expanded={help}
          aria-haspopup="dialog"
          onClick={() => setHelp(true)}
        >
          <Box component="span" sx={{ "@media (max-width: 480px)": { display: "none" } }}>
            Help
          </Box>
        </Button>
      </Stack>
      {help && <Help onClose={() => setHelp(false)} />}
      {!client && (
        <Typography variant="body2" color="text.secondary">
          Browser preview · Open in Docker Desktop to pull or remove images.
        </Typography>
      )}
      <Tabs
        value={tab}
        onChange={(_, value) => setTab(value)}
        aria-label="Cloudsmith"
        sx={{ borderBottom: 1, borderColor: "divider" }}
      >
        <Tab value="images" label="Images" id="images-tab" aria-controls="images-panel" />
        <Tab value="config" label="Config" id="config-tab" aria-controls="config-panel" />
      </Tabs>
      {request && <LinearProgress />}
      {warning && <Alert severity="warning">{warning}</Alert>}
      {error && (
        <Alert severity="error">
          {error} {images && "Showing the previous sync."}
        </Alert>
      )}
      <div role="tabpanel" id="config-panel" aria-labelledby="config-tab" hidden={tab !== "config"}>
        <Stack
          component="form"
          id="config"
          spacing={2}
          sx={{ maxWidth: 580, pt: 1 }}
          onSubmit={(event) => {
            event.preventDefault();
            if (request) return;
            const source = nextSettings(saved, repo, remember ? apiKey : "");
            void sync(source, apiKey || savedKey, true);
          }}
        >
          <TextField
            size="small"
            label={savedKey && !apiKey ? "API key (saved)" : "API key (private only)"}
            type="password"
            autoComplete="off"
            disabled={!!request}
            placeholder={savedKey ? "Leave blank to use saved key" : "Enter API key"}
            value={apiKey}
            onChange={(e) => {
              setApiKey(e.target.value.trim());
              if (!e.target.value.trim()) setRemember(false);
              setImages(undefined);
              setError("");
            }}
          />
          {client && apiKey && (
            <FormControlLabel
              control={
                <Checkbox
                  size="small"
                  disabled={!!request}
                  checked={remember}
                  onChange={(e) => setRemember(e.target.checked)}
                />
              }
              label={
                saved.creds ? "Replace saved API key after sync" : "Remember API key on this device"
              }
            />
          )}
          {saved.creds && (
            <Button
              size="small"
              sx={{ alignSelf: "start" }}
              disabled={!!request}
              onClick={() => {
                setApiKey("");
                setRemember(false);
                setImages(undefined);
                setError("");
                save({ ...saved, creds: undefined, cache: undefined });
              }}
            >
              Forget key for {saved.creds.organization}/{saved.creds.repo}
            </Button>
          )}
          <TextField
            required
            size="small"
            label="Organization (workspace)"
            disabled={!!request}
            placeholder="acme"
            value={repo.workspace}
            onChange={(e) => editRepository({ ...repo, workspace: e.target.value.trim() })}
          />
          <TextField
            required
            size="small"
            label="Repository"
            disabled={!!request}
            placeholder="containers"
            value={repo.repository}
            onChange={(e) => editRepository({ ...repo, repository: e.target.value.trim() })}
          />
          <FormControlLabel
            control={
              <Switch
                disabled={!!request}
                checked={saved.groupImages}
                onChange={(_, groupImages) => save({ ...saved, groupImages })}
              />
            }
            label="Group images by name"
          />
          <FormControlLabel
            control={
              <Switch
                disabled={!!request}
                checked={saved.pullByVersion}
                onChange={(_, pullByVersion) => save({ ...saved, pullByVersion })}
              />
            }
            label="Only pull by digest"
          />
        </Stack>
      </div>
      <div role="tabpanel" id="images-panel" aria-labelledby="images-tab" hidden={tab !== "images"}>
        {images ? (
          <Images
            images={images}
            active={tab === "images"}
            cached={cached}
            path={`${registry}/${repo.workspace}/${repo.repository}`}
            group={saved.groupImages}
            digestOnly={saved.pullByVersion}
          />
        ) : (
          !request && (
            <Typography>Enter your repository in Config, then select Sync images.</Typography>
          )
        )}
      </div>
    </Stack>
  );
}
