"""
Email Service for RFP Generation Tool

Purpose:
    Send transactional emails (welcome, activation, password reset, etc.)

    Supports multiple email providers:
    - Azure Communication Services (ACS)
    - SendGrid
    - SMTP (for development/testing)

AI Context:
    Email service is configurable via environment variables.
    Uses HTML templates with variable substitution.
    All emails logged for audit trail.

Usage:
    from app.services.email import EmailService

    email_service = EmailService()
    await email_service.send_welcome_email(
        to_email="user@who.int",
        user_name="John Doe",
        activation_link="https://..."
    )

Configuration:
    .env variables:
    - EMAIL_PROVIDER: "azure" | "sendgrid" | "smtp"
    - AZURE_COMMUNICATION_CONNECTION_STRING: For Azure Communication Services
    - SENDGRID_API_KEY: For SendGrid
    - SMTP_HOST, SMTP_PORT, SMTP_USERNAME, SMTP_PASSWORD: For SMTP
    - EMAIL_FROM_ADDRESS: Sender email
    - EMAIL_FROM_NAME: Sender name
"""

from typing import Optional, Dict, Any, List
from datetime import datetime
import logging
from email.mime.text import MIMEText
from email.mime.multipart import MIMEMultipart
import smtplib
import os

from app.core.config import settings

logger = logging.getLogger("rfp_tool.services.email")


class EmailService:
    """
    Email service with support for multiple providers

    Automatically selects provider based on configuration.
    Falls back to console logging if no provider configured (development mode).
    """

    def __init__(self):
        """Initialize email service with configured provider"""
        self.provider = os.getenv("EMAIL_PROVIDER", "console")  # Default to console for dev
        self.from_email = os.getenv("EMAIL_FROM_ADDRESS", "noreply@rfp-tool.who.int")
        self.from_name = os.getenv("EMAIL_FROM_NAME", "RFP Generation Tool")

        logger.info(
            f"Email service initialized",
            extra={"provider": self.provider, "from_email": self.from_email}
        )

    async def send_email(
        self,
        to_email: str,
        subject: str,
        html_content: str,
        plain_text_content: Optional[str] = None
    ) -> bool:
        """
        Send email using configured provider

        Args:
            to_email: Recipient email address
            subject: Email subject
            html_content: HTML email body
            plain_text_content: Plain text version (optional)

        Returns:
            True if sent successfully, False otherwise
        """
        try:
            logger.info(
                f"Sending email",
                extra={
                    "to": to_email,
                    "subject": subject,
                    "provider": self.provider
                }
            )

            if self.provider == "azure":
                return await self._send_via_azure(to_email, subject, html_content)
            elif self.provider == "sendgrid":
                return await self._send_via_sendgrid(to_email, subject, html_content)
            elif self.provider == "smtp":
                return await self._send_via_smtp(to_email, subject, html_content, plain_text_content)
            else:
                return self._log_to_console(to_email, subject, html_content)

        except (smtplib.SMTPException, ConnectionError, TimeoutError, OSError) as e:
            # Expected email delivery errors (network, SMTP issues, etc.)
            logger.error(
                f"Email delivery failed",
                extra={
                    "to": to_email,
                    "subject": subject,
                    "error": str(e),
                    "error_type": type(e).__name__,
                    "provider": self.provider
                },
                exc_info=True
            )
            return False

        except Exception as e:
            # Unexpected errors (programming bugs, etc.)
            # Re-raise to surface the issue rather than hiding it
            logger.critical(
                f"Unexpected error in email service - programming bug",
                extra={
                    "to": to_email,
                    "subject": subject,
                    "error": str(e),
                    "error_type": type(e).__name__,
                    "provider": self.provider
                },
                exc_info=True
            )
            raise  # Don't hide programming bugs

    async def send_welcome_email(
        self,
        to_email: str,
        user_name: str,
        activation_link: str
    ) -> bool:
        """
        Send welcome email with activation link

        Args:
            to_email: Recipient email
            user_name: User's full name
            activation_link: URL to activate account

        Returns:
            True if sent successfully
        """
        subject = "Welcome to RFP Generation Tool - Activate Your Account"

        html_content = self._render_welcome_template(
            user_name=user_name,
            activation_link=activation_link
        )

        return await self.send_email(
            to_email=to_email,
            subject=subject,
            html_content=html_content
        )

    async def send_activation_reminder(
        self,
        to_email: str,
        user_name: str,
        activation_link: str
    ) -> bool:
        """
        Send activation reminder email

        Args:
            to_email: Recipient email
            user_name: User's full name
            activation_link: URL to activate account

        Returns:
            True if sent successfully
        """
        subject = "Reminder: Activate Your RFP Tool Account"

        html_content = self._render_activation_reminder_template(
            user_name=user_name,
            activation_link=activation_link
        )

        return await self.send_email(
            to_email=to_email,
            subject=subject,
            html_content=html_content
        )

    # ========================================================================
    # ========================================================================

    async def _send_via_azure(
        self,
        to_email: str,
        subject: str,
        html_content: str
    ) -> bool:
        """Send email via Azure Communication Services"""
        try:
            from azure.communication.email import EmailClient

            connection_string = os.getenv("AZURE_COMMUNICATION_CONNECTION_STRING")
            if not connection_string:
                logger.error("Azure Communication Services connection string not configured")
                return False

            client = EmailClient.from_connection_string(connection_string)

            message = {
                "senderAddress": self.from_email,
                "recipients": {
                    "to": [{"address": to_email}]
                },
                "content": {
                    "subject": subject,
                    "html": html_content
                }
            }

            poller = client.begin_send(message)
            result = poller.result()

            logger.info(
                f"Email sent via Azure Communication Services",
                extra={
                    "to": to_email,
                    "message_id": result.message_id
                }
            )
            return True

        except Exception as e:
            logger.error(
                f"Azure Communication Services email failed",
                extra={"to": to_email, "error": str(e)},
                exc_info=True
            )
            return False

    async def _send_via_sendgrid(
        self,
        to_email: str,
        subject: str,
        html_content: str
    ) -> bool:
        """Send email via SendGrid"""
        try:
            from sendgrid import SendGridAPIClient
            from sendgrid.helpers.mail import Mail

            api_key = os.getenv("SENDGRID_API_KEY")
            if not api_key:
                logger.error("SendGrid API key not configured")
                return False

            message = Mail(
                from_email=(self.from_email, self.from_name),
                to_emails=to_email,
                subject=subject,
                html_content=html_content
            )

            sg = SendGridAPIClient(api_key)
            response = sg.send(message)

            logger.info(
                f"Email sent via SendGrid",
                extra={
                    "to": to_email,
                    "status_code": response.status_code
                }
            )
            return True

        except Exception as e:
            logger.error(
                f"SendGrid email failed",
                extra={"to": to_email, "error": str(e)},
                exc_info=True
            )
            return False

    async def _send_via_smtp(
        self,
        to_email: str,
        subject: str,
        html_content: str,
        plain_text_content: Optional[str] = None
    ) -> bool:
        """Send email via SMTP"""
        try:
            smtp_host = os.getenv("SMTP_HOST", "localhost")
            smtp_port = int(os.getenv("SMTP_PORT", "587"))
            smtp_username = os.getenv("SMTP_USERNAME")
            smtp_password = os.getenv("SMTP_PASSWORD")

            msg = MIMEMultipart("alternative")
            msg["From"] = f"{self.from_name} <{self.from_email}>"
            msg["To"] = to_email
            msg["Subject"] = subject

            if plain_text_content:
                msg.attach(MIMEText(plain_text_content, "plain"))
            msg.attach(MIMEText(html_content, "html"))

            with smtplib.SMTP(smtp_host, smtp_port) as server:
                server.starttls()
                if smtp_username and smtp_password:
                    server.login(smtp_username, smtp_password)
                server.send_message(msg)

            logger.info(
                f"Email sent via SMTP",
                extra={"to": to_email, "smtp_host": smtp_host}
            )
            return True

        except Exception as e:
            logger.error(
                f"SMTP email failed",
                extra={"to": to_email, "error": str(e)},
                exc_info=True
            )
            return False

    def _log_to_console(
        self,
        to_email: str,
        subject: str,
        html_content: str
    ) -> bool:
        """Log email to console (development mode)"""
        logger.info(
            f"\n{'='*80}\n"
            f"EMAIL (Console Mode)\n"
            f"{'='*80}\n"
            f"To: {to_email}\n"
            f"From: {self.from_name} <{self.from_email}>\n"
            f"Subject: {subject}\n"
            f"{'='*80}\n"
            f"{html_content}\n"
            f"{'='*80}\n"
        )
        return True

    # ========================================================================
    # ========================================================================

    def _render_welcome_template(
        self,
        user_name: str,
        activation_link: str
    ) -> str:
        """Render welcome email HTML template"""
        return f"""
<!DOCTYPE html>
<html>
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Welcome to RFP Generation Tool</title>
</head>
<body style="font-family: Arial, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px;">
    <div style="background-color: #0056b3; color: white; padding: 20px; text-align: center; border-radius: 5px 5px 0 0;">
        <h1 style="margin: 0;">Welcome to RFP Generation Tool</h1>
    </div>

    <div style="background-color: #f9f9f9; padding: 30px; border: 1px solid #ddd; border-top: none; border-radius: 0 0 5px 5px;">
        <p style="font-size: 16px;">Hello <strong>{user_name}</strong>,</p>

        <p>Your account has been created for the <strong>RFP Generation Tool</strong>. To get started, please activate your account by clicking the button below:</p>

        <div style="text-align: center; margin: 30px 0;">
            <a href="{activation_link}"
               style="background-color: #28a745; color: white; padding: 12px 30px; text-decoration: none; border-radius: 5px; font-weight: bold; display: inline-block;">
                Activate Your Account
            </a>
        </div>

        <p style="color: #666; font-size: 14px;">
            <strong>Note:</strong> This activation link will expire in 24 hours. If you didn't request this account, please ignore this email.
        </p>

        <hr style="border: none; border-top: 1px solid #ddd; margin: 30px 0;">

        <p style="font-size: 14px; color: #666;">
            If the button doesn't work, copy and paste this link into your browser:<br>
            <a href="{activation_link}" style="color: #0056b3; word-break: break-all;">{activation_link}</a>
        </p>

        <p style="font-size: 14px; color: #666; margin-top: 30px;">
            Best regards,<br>
            <strong>RFP Generation Tool Team</strong><br>
            World Health Organization
        </p>
    </div>

    <div style="text-align: center; padding: 20px; font-size: 12px; color: #999;">
        <p>This is an automated message. Please do not reply to this email.</p>
        <p>&copy; {datetime.utcnow().year} World Health Organization. All rights reserved.</p>
    </div>
</body>
</html>
"""

    def _render_activation_reminder_template(
        self,
        user_name: str,
        activation_link: str
    ) -> str:
        """Render activation reminder email HTML template"""
        return f"""
<!DOCTYPE html>
<html>
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Activate Your RFP Tool Account</title>
</head>
<body style="font-family: Arial, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px;">
    <div style="background-color: #ffc107; color: #333; padding: 20px; text-align: center; border-radius: 5px 5px 0 0;">
        <h1 style="margin: 0;">⏰ Reminder: Activate Your Account</h1>
    </div>

    <div style="background-color: #f9f9f9; padding: 30px; border: 1px solid #ddd; border-top: none; border-radius: 0 0 5px 5px;">
        <p style="font-size: 16px;">Hello <strong>{user_name}</strong>,</p>

        <p>We noticed you haven't activated your <strong>RFP Generation Tool</strong> account yet. Your activation link is still valid for a limited time.</p>

        <div style="text-align: center; margin: 30px 0;">
            <a href="{activation_link}"
               style="background-color: #28a745; color: white; padding: 12px 30px; text-decoration: none; border-radius: 5px; font-weight: bold; display: inline-block;">
                Activate Now
            </a>
        </div>

        <p style="color: #d9534f; font-size: 14px; background-color: #ffe6e6; padding: 15px; border-left: 4px solid #d9534f; border-radius: 3px;">
            <strong>⚠️ Important:</strong> This link will expire soon. Please activate your account to avoid re-registration.
        </p>

        <hr style="border: none; border-top: 1px solid #ddd; margin: 30px 0;">

        <p style="font-size: 14px; color: #666;">
            If the button doesn't work, copy and paste this link into your browser:<br>
            <a href="{activation_link}" style="color: #0056b3; word-break: break-all;">{activation_link}</a>
        </p>

        <p style="font-size: 14px; color: #666; margin-top: 30px;">
            Best regards,<br>
            <strong>RFP Generation Tool Team</strong><br>
            World Health Organization
        </p>
    </div>

    <div style="text-align: center; padding: 20px; font-size: 12px; color: #999;">
        <p>This is an automated message. Please do not reply to this email.</p>
        <p>&copy; {datetime.utcnow().year} World Health Organization. All rights reserved.</p>
    </div>
</body>
</html>
"""


_email_service: Optional[EmailService] = None


def get_email_service() -> EmailService:
    """
    Get singleton email service instance

    Returns:
        EmailService instance
    """
    global _email_service
    if _email_service is None:
        _email_service = EmailService()
    return _email_service
