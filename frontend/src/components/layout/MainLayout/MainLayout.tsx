/**
 * Main layout component with AppBar, navigation, and user menu
 * Includes logout functionality and language switcher
 */
import React, { useState } from 'react';
import { Outlet, useNavigate, useLocation } from 'react-router-dom';
import {
  AppBar,
  Box,
  Toolbar,
  Typography,
  IconButton,
  Menu,
  MenuItem,
  Container,
  Avatar,
  Tooltip,
  ListItemIcon,
  Divider,
  Badge,
  Button,
  useMediaQuery,
  useTheme,
} from '@mui/material';
import {
  Menu as MenuIcon,
  AccountCircle,
  Settings as SettingsIcon,
  Logout as LogoutIcon,
  Dashboard as DashboardIcon,
  Language as LanguageIcon,
  Notifications as NotificationsIcon,
  ArrowDropDown as ArrowDropDownIcon,
  People as PeopleIcon,
} from '@mui/icons-material';
import { useAuthStore } from '@store/auth.store';
import { useAuth } from '@features/auth/hooks/useAuth';
import { useTranslation } from 'react-i18next';
import { ROUTES } from '@core/constants/routes.constants';

/**
 * Main layout component
 * @returns JSX Element
 */
const MainLayout: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useAuthStore();
  const { logout } = useAuth();
  const { t, i18n } = useTranslation('common');
  // const { mode, toggleTheme } = useThemeContext();
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('md'));

  const [anchorElUser, setAnchorElUser] = useState<null | HTMLElement>(null);
  const [anchorElSettings, setAnchorElSettings] = useState<null | HTMLElement>(null);
  const [anchorElLang, setAnchorElLang] = useState<null | HTMLElement>(null);
  const settingsButtonRef = React.useRef<HTMLButtonElement>(null);

  // Mock notification count - replace with actual state/hook
  const notificationCount = 9;

  // Check if Projects (Dashboard) is active
  const isProjectsActive =
    location.pathname === ROUTES.DASHBOARD || location.pathname === ROUTES.HOME;

  /**
   * Opens user menu
   * @param event - Mouse event
   */
  const handleOpenUserMenu = (event: React.MouseEvent<HTMLElement>): void => {
    setAnchorElUser(event.currentTarget);
  };

  /**
   * Closes user menu
   */
  const handleCloseUserMenu = (): void => {
    setAnchorElUser(null);
  };

  /**
   * Opens settings menu
   * @param event - Mouse event
   */
  const handleOpenSettingsMenu = (event: React.MouseEvent<HTMLElement>): void => {
    setAnchorElSettings(event.currentTarget);
  };

  /**
   * Closes settings menu
   */
  const handleCloseSettingsMenu = (): void => {
    setAnchorElSettings(null);
  };


  /**
   * Closes language menu
   */
  const handleCloseLangMenu = (): void => {
    setAnchorElLang(null);
  };

  /**
   * Changes application language
   * @param lang - Language code
   */
  const handleLanguageChange = (lang: string): void => {
    i18n.changeLanguage(lang);
    handleCloseLangMenu();
  };

  /**
   * Handles logout action
   */
  const handleLogout = async (): Promise<void> => {
    handleCloseUserMenu();
    try {
      await logout();
    } catch (error) {
      console.error('Logout error:', error);
    }
  };

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', height: '100vh' }}>
      <AppBar
        position="static"
        elevation={0}
        sx={{
          background: '#0f172a',
          borderBottom: 'none',
          boxShadow: 'none',
          flexShrink: 0,
        }}
      >
        <Container maxWidth={false} sx={{ px: 1 }}>
          <Toolbar
            disableGutters
            sx={{
              minHeight: { xs: 64, sm: 72 },
              px: { xs: 1, sm: 1 },
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
            }}
          >
            {/* Left Section - Logo/Title */}
            <Box
              sx={{
                display: 'flex',
                alignItems: 'center',
                cursor: 'pointer',
                '&:hover': { opacity: 0.9 },
              }}
              onClick={() => navigate(ROUTES.DASHBOARD)}
            >
              <Box
                component="img"
                // src={logo}
                // alt="Logo"
                sx={{
                  height: { xs: 32, sm: 40 },
                  width: 'auto',
                  mr: 1.5,
                }}
              />
              <Typography
                variant="h6"
                noWrap
                component="div"
                sx={{
                  fontWeight: 700,
                  fontSize: { xs: '1.4rem', sm: '1.75rem' },
                  display: { xs: 'none', sm: 'block' },
                  letterSpacing: '-0.5px',
                  textShadow: '0 2px 4px rgba(0,0,0,0.1)',
                }}
              >
                {t('app.title')}
              </Typography>
            </Box>

            {/* Right Section - Menu Items and Icons */}
            <Box
              sx={{
                display: 'flex',
                alignItems: 'center',
                gap: 2,
              }}
            >
              {/* Desktop Menu Items - Projects and Settings */}
              <Box
                sx={{
                  display: { xs: 'none', md: 'flex' },
                  alignItems: 'center',
                  gap: 2,
                }}
              >
                {/* Projects - Active */}
                <Button
                  onClick={() => navigate(ROUTES.PROJECTS)}
                  sx={{
                    color: 'white',
                    fontWeight: 600,
                    fontSize: '1.05rem',
                    textTransform: 'none',
                    px: 3,
                    py: 1,
                    borderRadius: '20px',
                    border: isProjectsActive ? '2px solid white' : '2px solid transparent',
                    background: isProjectsActive ? 'rgba(255, 255, 255, 0.15)' : 'transparent',
                    '&:hover': {
                      border: '2px solid rgba(255, 255, 255, 0.6)',
                      background: 'rgba(255, 255, 255, 0.1)',
                    },
                    transition: 'all 0.2s ease',
                    cursor: 'pointer',
                  }}
                >
                  Projects
                </Button>

                {/* Settings with Dropdown */}
                <Button
                  ref={settingsButtonRef}
                  onClick={handleOpenSettingsMenu}
                  endIcon={<ArrowDropDownIcon sx={{ fontSize: 20 }} />}
                  sx={{
                    color: 'white',
                    fontWeight: 600,
                    fontSize: '1.05rem',
                    textTransform: 'none',
                    px: 3,
                    py: 1,
                    borderRadius: '20px',
                    border: '2px solid transparent',
                    background: 'transparent',
                    '&:hover': {
                      border: '2px solid rgba(255, 255, 255, 0.6)',
                      background: 'rgba(255, 255, 255, 0.1)',
                    },
                    transition: 'all 0.2s ease',
                    cursor: 'pointer',
                  }}
                >
                  Settings
                </Button>
                {/* Desktop Settings Menu */}
                {!isMobile && (
                  <Menu
                    sx={{ mt: '45px' }}
                    id="settings-menu"
                    anchorEl={anchorElSettings}
                    anchorOrigin={{
                      vertical: 'top',
                      horizontal: 'right',
                    }}
                    keepMounted
                    transformOrigin={{
                      vertical: 'top',
                      horizontal: 'right',
                    }}
                    open={Boolean(anchorElSettings)}
                    onClose={handleCloseSettingsMenu}
                    autoFocus={false}
                  >
                    <MenuItem
                      onClick={(event) => {
                        handleCloseSettingsMenu();
                        // Use setTimeout to ensure menu closes before navigation
                        setTimeout(() => {
                          navigate(ROUTES.CONFIGURATION_LIST);
                        }, 0);
                      }}
                    >
                      Configuration List
                    </MenuItem>
                    <MenuItem
                      onClick={(event) => {
                        handleCloseSettingsMenu();
                        // Use setTimeout to ensure menu closes before navigation
                        setTimeout(() => {
                          navigate(ROUTES.USERS);
                        }, 0);
                      }}
                    >
                      User Management
                    </MenuItem>
                  </Menu>
                )}
              </Box>
              {/* Mobile Menu Icon */}
              <IconButton
                sx={{
                  display: { xs: 'flex', md: 'none' },
                  color: 'white',
                  '&:hover': {
                    backgroundColor: 'rgba(255, 255, 255, 0.1)',
                  },
                  cursor: 'pointer',
                }}
                onClick={handleOpenSettingsMenu}
              >
                <MenuIcon />
              </IconButton>

              {/* Mobile Menu - Shows Projects and Settings */}
              {isMobile && (
                <Menu
                  sx={{ mt: '45px' }}
                  id="mobile-menu"
                  anchorEl={anchorElSettings}
                  anchorOrigin={{
                    vertical: 'top',
                    horizontal: 'right',
                  }}
                  keepMounted
                  transformOrigin={{
                    vertical: 'top',
                    horizontal: 'right',
                  }}
                  open={Boolean(anchorElSettings)}
                  onClose={handleCloseSettingsMenu}
                  autoFocus={false}
                >
                  <MenuItem
                    onClick={(event) => {
                      handleCloseSettingsMenu();
                      // Use setTimeout to ensure menu closes before navigation
                      setTimeout(() => {
                        navigate(ROUTES.DASHBOARD);
                      }, 0);
                    }}
                    selected={isProjectsActive}
                  >
                    <ListItemIcon>
                      <DashboardIcon fontSize="small" />
                    </ListItemIcon>
                    Projects
                  </MenuItem>
                  <MenuItem
                    onClick={(event) => {
                      handleCloseSettingsMenu();
                      // Use setTimeout to ensure menu closes before navigation
                      setTimeout(() => {
                        navigate(ROUTES.CONFIGURATION_LIST);
                      }, 0);
                    }}
                  >
                    <ListItemIcon>
                      <SettingsIcon fontSize="small" />
                    </ListItemIcon>
                    Report Configuration List
                  </MenuItem>
                  <MenuItem
                    onClick={(event) => {
                      handleCloseSettingsMenu();
                      // Use setTimeout to ensure menu closes before navigation
                      setTimeout(() => {
                        navigate(ROUTES.USERS);
                      }, 0);
                    }}
                  >
                    <ListItemIcon>
                      <PeopleIcon fontSize="small" />
                    </ListItemIcon>
                    User Management
                  </MenuItem>
                </Menu>
              )}

              {/* Theme Toggle */}
              {/* <Box sx={{ mr: { xs: 0, sm: 1 } }}>
                <Tooltip title={mode === 'dark' ? 'Light Mode' : 'Dark Mode'}>
                  <IconButton
                    onClick={toggleTheme}
                    sx={{
                      color: 'white',
                      '&:hover': {
                        backgroundColor: 'rgba(255, 255, 255, 0.1)',
                      },
                      cursor: 'pointer',
                    }}
                    size="large"
                  >
                    {mode === 'dark' ? <LightModeIcon /> : <DarkModeIcon />}
                  </IconButton>
                </Tooltip>
              </Box> */}

              {/* Language Switcher */}
              {/* <Box sx={{ mr: { xs: 0, sm: 1 } }}>
                <Tooltip title="Change Language">
                  <IconButton
                    onClick={handleOpenLangMenu}
                    sx={{
                      color: 'white',
                      '&:hover': {
                        backgroundColor: 'rgba(255, 255, 255, 0.1)',
                      },
                      cursor: 'pointer',
                    }}
                    size="large"
                  >
                    <LanguageIcon />
                  </IconButton>
                </Tooltip>
              </Box> */}

              {/* Notifications Bell with Badge */}
              <Tooltip title="Notifications">
                <IconButton
                  sx={{
                    color: 'white',
                    background: 'rgba(255, 255, 255, 0.1)',
                    borderRadius: '12px',
                    padding: '10px',
                    '&:hover': {
                      background: 'rgba(255, 255, 255, 0.2)',
                      transform: 'translateY(-2px)',
                    },
                    transition: 'all 0.3s ease',
                    cursor: 'pointer',
                  }}
                  size="large"
                >
                  <Badge
                    badgeContent={notificationCount}
                    color="error"
                    sx={{
                      '& .MuiBadge-badge': {
                        fontSize: '0.7rem',
                        minWidth: '20px',
                        height: '20px',
                        padding: '0 5px',
                        fontWeight: 600,
                        background: '#ff4757',
                        boxShadow: '0 2px 8px rgba(255,71,87,0.4)',
                        right: -2,
                        top: -2,
                      },
                    }}
                  >
                    <NotificationsIcon />
                  </Badge>
                </IconButton>
              </Tooltip>

              {/* User/Profile Icon */}
              <Tooltip title="Account">
                <IconButton
                  onClick={handleOpenUserMenu}
                  sx={{
                    p: 0,
                    '&:hover': {
                      transform: 'translateY(-2px)',
                    },
                    transition: 'all 0.3s ease',
                    cursor: 'pointer',
                  }}
                >
                  <Avatar
                    sx={{
                      background: 'linear-gradient(135deg, #3B82F6 0%, #2563EB 100%)',
                      width: { xs: 38, sm: 44 },
                      height: { xs: 38, sm: 44 },
                      fontWeight: 600,
                      fontSize: '1.1rem',
                      boxShadow: '0 4px 12px rgba(59, 130, 246, 0.4)',
                      border: '2px solid rgba(255,255,255,0.3)',
                    }}
                  >
                    {user?.name?.charAt(0).toUpperCase() || 'A'}
                  </Avatar>
                </IconButton>
              </Tooltip>
              <Menu
                sx={{ mt: '45px' }}
                id="menu-appbar"
                anchorEl={anchorElUser}
                anchorOrigin={{
                  vertical: 'top',
                  horizontal: 'right',
                }}
                keepMounted
                transformOrigin={{
                  vertical: 'top',
                  horizontal: 'right',
                }}
                open={Boolean(anchorElUser)}
                onClose={handleCloseUserMenu}
                autoFocus={false}
              >
                <MenuItem disabled>
                  <Typography textAlign="center" variant="body2" color="text.secondary">
                    {user?.email}
                  </Typography>
                </MenuItem>
                <Divider />
                <MenuItem
                  onClick={(e) => {
                    e.stopPropagation();
                    handleCloseUserMenu();
                    navigate(ROUTES.PROFILE);
                  }}
                >
                  <ListItemIcon>
                    <AccountCircle fontSize="small" />
                  </ListItemIcon>
                  {t('navigation.profile')}
                </MenuItem>
                <MenuItem
                  onClick={(e) => {
                    e.stopPropagation();
                    handleCloseUserMenu();
                    navigate(ROUTES.SETTINGS);
                  }}
                >
                  <ListItemIcon>
                    <SettingsIcon fontSize="small" />
                  </ListItemIcon>
                  {t('navigation.settings')}
                </MenuItem>
                <Divider />
                <MenuItem
                  onClick={(e) => {
                    e.stopPropagation();
                    handleLogout();
                  }}
                >
                  <ListItemIcon>
                    <LogoutIcon fontSize="small" />
                  </ListItemIcon>
                  {t('navigation.logout')}
                </MenuItem>
              </Menu>

              {/* Language Menu - Available on all screen sizes */}
              <Menu
                sx={{ mt: '45px' }}
                id="language-menu"
                anchorEl={anchorElLang}
                anchorOrigin={{
                  vertical: 'top',
                  horizontal: 'right',
                }}
                keepMounted
                transformOrigin={{
                  vertical: 'top',
                  horizontal: 'right',
                }}
                open={Boolean(anchorElLang)}
                onClose={handleCloseLangMenu}
                autoFocus={false}
              >
                <MenuItem
                  onClick={(e) => {
                    e.stopPropagation();
                    handleLanguageChange('en');
                  }}
                  selected={i18n.language === 'en'}
                >
                  <ListItemIcon>
                    <LanguageIcon fontSize="small" />
                  </ListItemIcon>
                  English
                </MenuItem>
                <MenuItem
                  onClick={(e) => {
                    e.stopPropagation();
                    handleLanguageChange('fr');
                  }}
                  selected={i18n.language === 'fr'}
                >
                  <ListItemIcon>
                    <LanguageIcon fontSize="small" />
                  </ListItemIcon>
                  Français
                </MenuItem>
              </Menu>
            </Box>
          </Toolbar>
        </Container>
      </AppBar>

      {/* Main Content */}
      <Box component="main" sx={{ flexGrow: 1, bgcolor: '#0f172a', overflow: 'auto' }}>
        <Outlet />
      </Box>
    </Box>
  );
};

export default MainLayout;
