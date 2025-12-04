/**
 * Login page component
 * Supports local, mock, and Azure AD authentication
 */
import React, { useState, useEffect } from 'react';
import { Container, Box, Typography, Paper, Divider, CircularProgress } from '@mui/material';
import { Button, TextField, Alert } from '@components/wrappers';
import { ErrorModal } from '@components/common/ErrorModal';
import { useAuth } from '../hooks/useAuth';
import { authConfig, AuthProvider } from '@core/config/auth.config';
import { authService } from '../services/auth.service';
import { useAuthStore } from '@store/auth.store';
import { Formik, Form } from 'formik';
import * as Yup from 'yup';
import GradingIcon from '@mui/icons-material/Grading';
import LoginIcon from '@mui/icons-material/Login';
import LockOutlinedIcon from '@mui/icons-material/LockOutlined';
import { useNavigate } from 'react-router-dom';
import whoLogo from '@assets/who_logo.svg';

const validationSchema = Yup.object({
  email: Yup.string().email('Invalid email').required('Email is required'),
  password: Yup.string().required('Password is required'),
});

const Login: React.FC = () => {
  const { login, loginWithAzureAD, isLoading } = useAuth();
  const navigate = useNavigate();
  const { setAuth } = useAuthStore();
  const [error, setError] = useState('');
  const [checkingRedirect, setCheckingRedirect] = useState(true);
  const useMockAuth = import.meta.env.VITE_USE_MOCK_AUTH === 'true';
  const useMockAzureAD = authConfig.useMockAzureAD;

  console.log('🔍 Auth Config:', {
    provider: authConfig.provider,
    envProvider: import.meta.env.VITE_AUTH_PROVIDER,
    isAzureAD: authConfig.provider === AuthProvider.AZURE_AD,
    useMockAzureAD: authConfig.useMockAzureAD,
  });

  // Handle redirect callback from Azure AD
  useEffect(() => {
    const handleRedirect = async () => {
      if (authConfig.provider === AuthProvider.AZURE_AD) {
        try {
          const authData = await authService.handleRedirectCallback();
          if (authData) {
            // User just returned from Azure AD redirect, complete login
            setAuth(authData.user, authData.accessToken, authData.refreshToken);
            navigate('/projects');
            return;
          }
        } catch (err: any) {
          console.error('Redirect callback error:', err);
          setError(err.message || 'Login failed after redirect');
        }
      }
      setCheckingRedirect(false);
    };

    handleRedirect();
  }, [navigate, setAuth]);

  const handleLocalLogin = async (values: any) => {
    try {
      setError('');
      await login(values);
    } catch (err: any) {
      setError(err.message || 'Login failed');
    }
  };

  const handleAzureLogin = async () => {
    try {
      setError('');
      await loginWithAzureAD();
    } catch (err: any) {
      // Don't show error if user cancelled the popup
      const isUserCancelled =
        err?.isUserCancelled === true ||
        err?.message === 'USER_CANCELLED' ||
        err?.errorCode === 'user_cancelled' ||
        err?.message?.includes('user_cancelled') ||
        err?.message?.includes('User cancelled');

      if (!isUserCancelled) {
        setError(err.message || 'Azure AD login failed');
      }
    }
  };

  // Show Azure AD login if provider is azure-ad
  const showAzureADLogin = authConfig.provider === AuthProvider.AZURE_AD;

  // Show loading while checking redirect
  if (checkingRedirect && showAzureADLogin) {
    return (
      <Box
        sx={{
          minHeight: '100vh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          background: 'linear-gradient(135deg, #0f172a 0%, #1e293b 50%, #0f172a 100%)',
        }}
      >
        <Box sx={{ textAlign: 'center' }}>
          <CircularProgress size={48} sx={{ mb: 3, color: '#6366f1' }} />
          <Typography variant="h6" sx={{ color: 'white', fontWeight: 500 }}>
            Checking authentication...
          </Typography>
        </Box>
      </Box>
    );
  }

  return (
    <Box
      sx={{
        minHeight: '100vh',
        display: 'flex',
        flexDirection: { xs: 'column', md: 'row' },
        position: 'relative',
        overflow: { xs: 'auto', md: 'hidden' },
        background: 'linear-gradient(135deg, #0f172a 0%, #1e293b 50%, #0f172a 100%)',
      }}
    >
      {/* WHO Logo at Top Left */}
      <Box
        sx={{
          position: 'absolute',
          top: { xs: 20, sm: 32 },
          left: { xs: 20, sm: 40 },
          zIndex: 10,
        }}
      >
        <Box
          component="img"
          src={whoLogo}
          alt="World Health Organization"
          sx={{
            height: { xs: 40, sm: 50 },
            width: 'auto',
            display: 'block',
          }}
        />
      </Box>

      {/* Animated Background Elements */}
      <Box
        sx={{
          position: 'absolute',
          top: '-20%',
          right: '-10%',
          width: '600px',
          height: '600px',
          background: 'radial-gradient(circle, rgba(99, 102, 241, 0.15) 0%, transparent 70%)',
          borderRadius: '50%',
          filter: 'blur(60px)',
          animation: 'float 20s ease-in-out infinite',
          '@keyframes float': {
            '0%, 100%': { transform: 'translate(0, 0)' },
            '50%': { transform: 'translate(-50px, 50px)' },
          },
        }}
      />
      <Box
        sx={{
          position: 'absolute',
          bottom: '-20%',
          left: '-10%',
          width: '500px',
          height: '500px',
          background: 'radial-gradient(circle, rgba(99, 102, 241, 0.1) 0%, transparent 70%)',
          borderRadius: '50%',
          filter: 'blur(60px)',
          animation: 'float 15s ease-in-out infinite reverse',
        }}
      />

      {/* PATTERN 2: Geometric Grid Lines with Purple Glow */}
      <Box
        sx={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          backgroundImage: `
            linear-gradient(90deg, rgba(99, 102, 241, 0.25) 1px, transparent 1px),
            linear-gradient(0deg, rgba(99, 102, 241, 0.25) 1px, transparent 1px)
          `,
          backgroundSize: '80px 80px',
          animation: 'gridPulse 4s ease-in-out infinite',
          '@keyframes gridPulse': {
            '0%, 100%': {
              opacity: 0.5,
            },
            '50%': {
              opacity: 0.8,
            },
          },
        }}
      />
      {/* Grid intersection points with glow */}
      {[...Array(30)].map((_, i) => {
        const x = (i % 6) * 20 + 10;
        const y = Math.floor(i / 6) * 20 + 10;
        const delay = Math.random() * 3;

        return (
          <Box
            key={i}
            sx={{
              position: 'absolute',
              width: '6px',
              height: '6px',
              borderRadius: '50%',
              bgcolor: 'rgba(99, 102, 241, 0.6)',
              top: `${y}%`,
              left: `${x}%`,
              boxShadow: '0 0 20px rgba(99, 102, 241, 0.8)',
              animation: `gridGlow ${3 + Math.random() * 2}s ease-in-out infinite`,
              animationDelay: `${delay}s`,
              '@keyframes gridGlow': {
                '0%, 100%': {
                  transform: 'scale(1)',
                  opacity: 0.4,
                },
                '50%': {
                  transform: 'scale(1.5)',
                  opacity: 1,
                },
              },
            }}
          />
        );
      })}

      {/* Welcome Text Section - Shows on top for mobile */}
      <Box
        sx={{
          display: { xs: 'flex', md: 'none' },
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          width: '100%',
          px: 4,
          pt: 15,
          pb: 6,
          position: 'relative',
          zIndex: 1,
          minHeight: { xs: '40vh', sm: '35vh' },
        }}
      >
        <Box sx={{ maxWidth: '90%', textAlign: 'center' }}>
          <Typography
            variant="h2"
            sx={{
              color: 'white',
              fontWeight: 700,
              mb: 2.5,
              fontSize: { xs: '2rem', sm: '2.5rem' },
              letterSpacing: '-0.02em',
              lineHeight: 1.2,
            }}
          >
            Welcome to the RFP Evaluation Tool
          </Typography>
          <Typography
            variant="body1"
            sx={{
              color: 'rgba(255, 255, 255, 0.8)',
              fontWeight: 400,
              lineHeight: 1.7,
              fontSize: { xs: '1rem', sm: '1.1rem' },
              mb: 3,
            }}
          >
            Streamline your procurement process with intelligent vendor analysis.
            Our AI-powered platform automates evaluation, ensures compliance, and
            delivers comprehensive comparative insights.
          </Typography>

          {/* Features - Mobile */}
          <Box sx={{ mt: 3, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 1.5 }}>
            <Box
              sx={{
                color: 'white',
                display: 'flex',
                alignItems: 'center',
                gap: 1.5,
                fontSize: { xs: '0.95rem', sm: '1rem' },
              }}
            >
              <Box
                sx={{
                  width: 6,
                  height: 6,
                  borderRadius: '50%',
                  bgcolor: '#6366f1',
                  flexShrink: 0,
                }}
              />
              <Typography variant="body2" sx={{ color: 'white', fontSize: { xs: '0.95rem', sm: '1rem' } }}>
                AI-Powered Vendor Evaluation
              </Typography>
            </Box>
            <Box
              sx={{
                color: 'white',
                display: 'flex',
                alignItems: 'center',
                gap: 1.5,
                fontSize: { xs: '0.95rem', sm: '1rem' },
              }}
            >
              <Box
                sx={{
                  width: 6,
                  height: 6,
                  borderRadius: '50%',
                  bgcolor: '#6366f1',
                  flexShrink: 0,
                }}
              />
              <Typography variant="body2" sx={{ color: 'white', fontSize: { xs: '0.95rem', sm: '1rem' } }}>
                Automated Eligibility Checks
              </Typography>
            </Box>
            <Box
              sx={{
                color: 'white',
                display: 'flex',
                alignItems: 'center',
                gap: 1.5,
                fontSize: { xs: '0.95rem', sm: '1rem' },
              }}
            >
              <Box
                sx={{
                  width: 6,
                  height: 6,
                  borderRadius: '50%',
                  bgcolor: '#6366f1',
                  flexShrink: 0,
                }}
              />
              <Typography variant="body2" sx={{ color: 'white', fontSize: { xs: '0.95rem', sm: '1rem' } }}>
                Comprehensive Comparative Analysis
              </Typography>
            </Box>
          </Box>
        </Box>
      </Box>

      {/* Left Side - Branding (Desktop only) */}
      <Box
        sx={{
          flex: 1,
          display: { xs: 'none', md: 'flex' },
          flexDirection: 'column',
          justifyContent: 'center',
          alignItems: 'center',
          pr: 0,
          pl: 8,
          position: 'relative',
          zIndex: 1,
        }}
      >
        <Box
          sx={{
            maxWidth: { xs: '100%', md: '600px' },
            px: { xs: 2, sm: 3, md: 0 },
          }}
        >
          {/* Welcome Text */}
          <Typography
            variant="h2"
            sx={{
              color: 'white',
              fontWeight: 700,
              mb: { xs: 2, md: 3 },
              fontSize: { xs: '1.75rem', sm: '2rem', md: '3.25rem', lg: '3.5rem' },
              letterSpacing: '-0.02em',
              lineHeight: 1.2,
              textAlign: 'center',
            }}
          >
            Welcome to the RFP Evaluation Tool
          </Typography>
          <Typography
            variant="body1"
            sx={{
              color: 'rgba(255, 255, 255, 0.8)',
              fontWeight: 400,
              lineHeight: 1.7,
              fontSize: { xs: '0.9rem', sm: '1rem', md: '1.2rem' },
              mb: { xs: 3, md: 5 },
              textAlign: 'center',
              display: { xs: 'block', md: 'block' },
            }}
          >
            Streamline your procurement process with intelligent vendor analysis.
            Our AI-powered platform automates evaluation, ensures compliance, and
            delivers comprehensive comparative insights.
          </Typography>

          {/* Features */}
          <Box sx={{ mt: { xs: 3, md: 5 }, display: { xs: 'none', md: 'flex' }, flexDirection: 'column', alignItems: 'center' }}>
            <Box
              sx={{
                color: 'white',
                mb: 2.5,
                display: 'flex',
                alignItems: 'center',
                gap: 2,
                fontSize: '1.1rem',
              }}
            >
              <Box
                sx={{
                  width: 8,
                  height: 8,
                  borderRadius: '50%',
                  bgcolor: '#6366f1',
                  flexShrink: 0,
                }}
              />
              <Typography variant="body1" sx={{ whiteSpace: 'nowrap' }}>
                AI-Powered Vendor Evaluation
              </Typography>
            </Box>
            <Box
              sx={{
                color: 'white',
                mb: 2.5,
                display: 'flex',
                alignItems: 'center',
                gap: 2,
                fontSize: '1.1rem',
              }}
            >
              <Box
                sx={{
                  width: 8,
                  height: 8,
                  borderRadius: '50%',
                  bgcolor: '#6366f1',
                  flexShrink: 0,
                }}
              />
              <Typography variant="body1" sx={{ whiteSpace: 'nowrap' }}>
                Automated Eligibility Checks
              </Typography>
            </Box>
            <Box
              sx={{
                color: 'white',
                display: 'flex',
                alignItems: 'center',
                gap: 2,
                fontSize: '1.1rem',
              }}
            >
              <Box
                sx={{
                  width: 8,
                  height: 8,
                  borderRadius: '50%',
                  bgcolor: '#6366f1',
                  flexShrink: 0,
                }}
              />
              <Typography variant="body1" sx={{ whiteSpace: 'nowrap' }}>
                Comprehensive Comparative Analysis
              </Typography>
            </Box>
          </Box>
        </Box>
      </Box>

      {/* Right Side - Login Form */}
      <Box
        sx={{
          flex: { xs: 'none', md: 0.5 },
          display: 'flex',
          alignItems: 'center',
          justifyContent: { xs: 'center', md: 'flex-start' },
          p: { xs: 3, sm: 4, md: 4 },
          pt: { xs: 2, sm: 3, md: 4 },
          pb: { xs: 10, sm: 10, md: 4 },
          pl: { md: 0 },
          pr: { md: 8 },
          position: 'relative',
          zIndex: 1,
          width: { xs: '100%', md: 'auto' },
        }}
      >
        <Paper
          elevation={0}
          sx={{
            p: { xs: 2, sm: 5, md: 6 },
            py: { xs: 2.5, sm: 5, md: 8 },
            width: '100%',
            maxWidth: '520px',
            minHeight: '50px',
            borderRadius: { xs: '16px', sm: '24px' },
            background: 'rgba(30, 41, 59, 0.8)',
            backdropFilter: 'blur(20px)',
            border: '1px solid rgba(255, 255, 255, 0.1)',
            boxShadow: '0 8px 32px rgba(0, 0, 0, 0.3)',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'center',
            position: 'relative',
            overflow: 'hidden',
            transition: 'all 0.4s ease',
            '&:hover': {
              border: '1px solid rgba(99, 102, 241, 0.3)',
              boxShadow: '0 8px 32px rgba(0, 0, 0, 0.3), 0 0 40px rgba(99, 102, 241, 0.2)',
              transform: 'translateY(-2px)',
            },
          }}
        >
          {/* Decorative Top Banner with Gradient */}
          <Box
            sx={{
              position: 'absolute',
              top: 0,
              left: 0,
              right: 0,
              height: '4px',
              background: 'linear-gradient(90deg, #6366f1 0%, #8b5cf6 50%, #6366f1 100%)',
              backgroundSize: '200% 100%',
              animation: 'shimmer 3s ease-in-out infinite',
              '@keyframes shimmer': {
                '0%, 100%': {
                  backgroundPosition: '0% 0%',
                },
                '50%': {
                  backgroundPosition: '100% 0%',
                },
              },
            }}
          />

          {/* Secure Badge - Top Right Corner */}
          <Box
            sx={{
              position: 'absolute',
              top: 24,
              right: 24,
              display: 'flex',
              alignItems: 'center',
              gap: 0.5,
              px: 1.5,
              py: 0.5,
              borderRadius: '12px',
              background: 'rgba(99, 102, 241, 0.1)',
              border: '1px solid rgba(99, 102, 241, 0.3)',
              boxShadow: '0 2px 8px rgba(99, 102, 241, 0.2)',
              overflow: 'hidden',
              '&::before': {
                content: '""',
                position: 'absolute',
                top: 0,
                left: '-100%',
                width: '100%',
                height: '100%',
                background: 'linear-gradient(90deg, transparent, rgba(255, 255, 255, 0.15), transparent)',
                animation: 'secureShine 3s ease-in-out infinite',
              },
              '@keyframes secureShine': {
                '0%': { left: '-100%' },
                '50%': { left: '100%' },
                '100%': { left: '100%' },
              },
            }}
          >
            <LockOutlinedIcon sx={{ fontSize: 14, color: '#6366f1' }} />
            <Typography
              sx={{
                fontSize: '0.7rem',
                color: '#6366f1',
                fontWeight: 600,
                letterSpacing: '0.5px',
              }}
            >
              SECURE
            </Typography>
          </Box>

          {/* Logo/Application Title */}
          <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center', mb: { xs: 1.5, sm: 2 } }}>
            <Box
              sx={{
                p: { xs: 1.25, sm: 1.5 },
                borderRadius: '12px',
                background: 'rgba(99, 102, 241, 0.15)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <GradingIcon sx={{ fontSize: { xs: 24, sm: 28 }, color: '#6366f1' }} />
            </Box>
            <Typography
              variant="h6"
              component="div"
              sx={{
                color: 'white',
                fontWeight: 700,
                fontSize: { xs: '1.5rem', sm: '1.75rem' },
                letterSpacing: '-0.01em',
                ml: 1.5,
              }}
            >
              RFP Evaluation
            </Typography>
          </Box>

          {/* Welcome Message */}
          <Box sx={{ mt: { xs: 1, sm: 2 }, mb: { xs: 2, sm: 3 }, textAlign: 'center' }}>
            <Typography
              variant="h5"
              sx={{
                color: 'white',
                fontWeight: 600,
                mb: 0.5,
                fontSize: { xs: '1.25rem', sm: '1.5rem' },
              }}
            >
              Welcome Back!
            </Typography>
            <Typography
              variant="body2"
              sx={{
                color: 'rgba(255, 255, 255, 0.6)',
                fontSize: { xs: '0.85rem', sm: '0.9rem' },
              }}
            >
              Login to Continue Your Evaluation Journey
            </Typography>
          </Box>

          {/* Error Modal - Matches login page theme */}
          <ErrorModal
            open={!!error}
            message={error}
            onClose={() => setError('')}
            title="Login Failed"
          />

          {/* Azure AD Login (Real or Mock) */}
          {showAzureADLogin ? (
            <Box>
              {useMockAzureAD && (
                <Alert severity="info" sx={{ mb: { xs: 2, sm: 3 } }}>
                  <Typography variant="caption" component="div">
                    <strong>Mock Azure AD Mode</strong>
                  </Typography>
                  <Typography variant="caption">
                    This will simulate Azure AD login without requiring actual credentials.
                  </Typography>
                </Alert>
              )}
              <Button
                variant="contained"
                fullWidth
                startIcon={<LoginIcon />}
                onClick={handleAzureLogin}
                loading={isLoading}
                size="large"
                sx={{
                  bgcolor: '#6366f1',
                  color: 'white',
                  textTransform: 'none',
                  py: { xs: 1.5, sm: 1.75 },
                  fontSize: { xs: '0.95rem', sm: '1rem' },
                  fontWeight: 600,
                  borderRadius: '12px',
                  boxShadow: '0 4px 12px rgba(99, 102, 241, 0.3)',
                  transition: 'all 0.3s ease',
                  position: 'relative',
                  overflow: 'hidden',
                  '&::before': {
                    content: '""',
                    position: 'absolute',
                    top: 0,
                    left: '-100%',
                    width: '100%',
                    height: '100%',
                    background: 'linear-gradient(90deg, transparent, rgba(255, 255, 255, 0.25), transparent)',
                    animation: 'loginShine 3s ease-in-out infinite',
                  },
                  '@keyframes loginShine': {
                    '0%': { left: '-100%' },
                    '50%': { left: '100%' },
                    '100%': { left: '100%' },
                  },
                  '&:hover': {
                    bgcolor: '#4f46e5',
                    transform: 'translateY(-2px)',
                    boxShadow: '0 6px 20px rgba(99, 102, 241, 0.4)',
                  },
                  '&:active': {
                    transform: 'scale(0.98)',
                  },
                }}
              >
                Login With WHO SSO
              </Button>

              {/* Divider with text */}
              <Box sx={{ mt: { xs: 3, sm: 5 }, mb: { xs: 2, sm: 3 }, display: 'flex', alignItems: 'center', gap: 2 }}>
                <Box sx={{ flex: 1, height: '1px', background: 'rgba(255, 255, 255, 0.1)' }} />
                <Typography sx={{ color: 'rgba(255, 255, 255, 0.4)', fontSize: { xs: '0.7rem', sm: '0.75rem' }, px: 1 }}>
                  Secure WHO Authentication
                </Typography>
                <Box sx={{ flex: 1, height: '1px', background: 'rgba(255, 255, 255, 0.1)' }} />
              </Box>
            </Box>
          ) : (
            /* Local/Mock Login Form */
            <Box>
              {useMockAuth && (
                <Alert severity="info" sx={{ mb: 3 }}>
                  <Typography variant="caption" component="div">
                    <strong>Demo Accounts:</strong>
                  </Typography>
                  <Typography variant="caption" component="div">
                    Admin: admin@example.com / admin123
                  </Typography>
                  <Typography variant="caption" component="div">
                    User: user@example.com / user123
                  </Typography>
                  <Typography
                    variant="caption"
                    component="div"
                    sx={{ mt: 0.5, fontStyle: 'italic' }}
                  >
                    Or use any email with password (min 3 chars)
                  </Typography>
                </Alert>
              )}

              <Formik
                initialValues={{ email: '', password: '' }}
                validationSchema={validationSchema}
                onSubmit={handleLocalLogin}
              >
                {({ values, errors, touched, handleChange, handleBlur }) => (
                  <Form>
                    <TextField
                      fullWidth
                      name="email"
                      label="Email"
                      type="email"
                      value={values.email}
                      onChange={handleChange}
                      onBlur={handleBlur}
                      error={touched.email && !!errors.email}
                      helperText={touched.email && errors.email}
                      sx={{ mb: 2.5 }}
                    />
                    <TextField
                      fullWidth
                      name="password"
                      label="Password"
                      type="password"
                      value={values.password}
                      onChange={handleChange}
                      onBlur={handleBlur}
                      error={touched.password && !!errors.password}
                      helperText={touched.password && errors.password}
                      sx={{ mb: 3.5 }}
                    />
                    <Button
                      variant="contained"
                      type="submit"
                      fullWidth
                      loading={isLoading}
                      size="large"
                      sx={{
                        bgcolor: '#6366f1',
                        color: 'white',
                        '&:hover': {
                          bgcolor: '#4f46e5',
                        },
                        textTransform: 'none',
                        py: 1.75,
                        fontSize: '1rem',
                        fontWeight: 600,
                        borderRadius: '12px',
                        boxShadow: '0 4px 12px rgba(99, 102, 241, 0.3)',
                      }}
                    >
                      Log In
                    </Button>
                  </Form>
                )}
              </Formik>

              <Divider sx={{ my: 3, borderColor: 'rgba(255, 255, 255, 0.1)' }}>
                <Typography sx={{ color: 'rgba(255, 255, 255, 0.5)', fontSize: '0.875rem' }}>
                  OR
                </Typography>
              </Divider>

              <Box sx={{ textAlign: 'center' }}>
                <Typography variant="body2" sx={{ color: 'rgba(255, 255, 255, 0.7)' }}>
                  Don't have an account?{' '}
                  <Button
                    variant="text"
                    onClick={() => navigate('/register')}
                    sx={{
                      color: '#6366f1',
                      fontWeight: 600,
                      textTransform: 'none',
                      '&:hover': {
                        background: 'rgba(99, 102, 241, 0.1)',
                      },
                    }}
                  >
                    Register
                  </Button>
                </Typography>
              </Box>
            </Box>
          )}
        </Paper>
      </Box>

      {/* Footer */}
      <Box
        sx={{
          position: 'absolute',
          bottom: 20,
          left: 0,
          right: 0,
          textAlign: 'center',
          zIndex: 1,
        }}
      >
        <Typography
          variant="caption"
          sx={{
            color: 'rgba(255, 255, 255, 0.5)',
            fontSize: '0.75rem',
          }}
        >
          © 2025 World Health Organization. All rights reserved.
        </Typography>
      </Box>
    </Box>
  );
};

export default Login;
