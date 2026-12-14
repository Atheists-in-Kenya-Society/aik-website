<?php
declare(strict_types=1);

namespace AikCore;

use RuntimeException;

/**
 * Safaricom Daraja client (Lipa Na M-Pesa Online / STK Push).
 *
 * Transport is injectable for tests:
 *   fn(string $method, string $url, array $headers, ?string $body): array{status:int, body:string}
 * When null, cURL is used.
 */
final class DarajaClient
{
    private ?string $accessToken = null;
    private int $tokenExpiresAt = 0;
    /** @var callable|null */ private $transport;
    /** @var callable */ private $clock;

    /**
     * @param array{consumer_key:string,consumer_secret:string,shortcode:string,passkey:string,
     *              base_url:string,callback_url:string,timeout:int} $config
     */
    public function __construct(
        private array $config,
        ?callable $transport = null,
        ?callable $clock = null,
    ) {
        $this->transport = $transport;
        $this->clock = $clock ?? fn(): int => time();
    }

    public static function sandbox(array $cfg): self
    {
        $cfg['base_url'] = $cfg['base_url'] ?? 'https://sandbox.safaricom.co.ke';
        return new self($cfg);
    }

    /** STK password: base64(Shortcode + Passkey + Timestamp[YYYYMMDDHHmmss]). */
    public function generatePassword(string $timestamp): string
    {
        return base64_encode($this->config['shortcode'] . $this->config['passkey'] . $timestamp);
    }

    public function accessToken(): string
    {
        $now = ($this->clock)();
        if ($this->accessToken !== null && $now < $this->tokenExpiresAt - 60) {
            return $this->accessToken;
        }
        $basic = base64_encode($this->config['consumer_key'] . ':' . $this->config['consumer_secret']);
        $res = $this->request('GET', '/oauth/v1/generate?grant_type=client_credentials',
            ['Authorization: Basic ' . $basic], null);
        $data = json_decode($res['body'], true);
        if (($res['status'] ?? 0) !== 200 || empty($data['access_token'])) {
            throw new RuntimeException('Daraja OAuth failed (HTTP ' . ($res['status'] ?? '?') . '): ' . $res['body']);
        }
        $this->accessToken = (string) $data['access_token'];
        $this->tokenExpiresAt = $now + max(60, (int) ($data['expires_in'] ?? 3600));
        return $this->accessToken;
    }

    /**
     * Initiate STK Push.
     * @return array{checkout_id:string,merchant_request_id:string,response_description:string}
     */
    public function stkPush(string $phone254, int $amountKsh, string $accountReference, string $description): array
    {
        if (!PhoneNumber::isValidKe($phone254)) {
            throw new RuntimeException('Invalid phone for STK Push: ' . $phone254);
        }
        if ($amountKsh < 1) {
            throw new RuntimeException('Invalid amount for STK Push');
        }
        $timestamp = gmdate('YmdHis', ($this->clock)());
        $payload = [
            'BusinessShortCode' => $this->config['shortcode'],
            'Password' => $this->generatePassword($timestamp),
            'Timestamp' => $timestamp,
            'TransactionType' => 'CustomerPayBillOnline',
            'Amount' => $amountKsh,
            'PartyA' => $phone254,
            'PartyB' => $this->config['shortcode'],
            'PhoneNumber' => $phone254,
            'CallBackURL' => $this->config['callback_url'],
            'AccountReference' => substr($accountReference, 0, 12),
            'TransactionDesc' => substr($description, 0, 13),
        ];
        $res = $this->request('POST', '/mpesa/stkpush/v1/processrequest', [
            'Authorization: Bearer ' . $this->accessToken(),
            'Content-Type: application/json',
        ], json_encode($payload));
        $data = json_decode($res['body'], true);
        if (($res['status'] ?? 0) !== 200 || ($data['ResponseCode'] ?? null) !== '0' || empty($data['CheckoutRequestID'])) {
            throw new RuntimeException('STK Push rejected (HTTP ' . ($res['status'] ?? '?') . '): ' . $res['body']);
        }
        return [
            'checkout_id' => (string) $data['CheckoutRequestID'],
            'merchant_request_id' => (string) ($data['MerchantRequestID'] ?? ''),
            'response_description' => (string) ($data['ResponseDescription'] ?? ''),
        ];
    }

    /** Query the final status of a previously pushed transaction. */
    public function stkStatus(string $checkoutId): array
    {
        $timestamp = gmdate('YmdHis', ($this->clock)());
        $payload = [
            'BusinessShortCode' => $this->config['shortcode'],
            'Password' => $this->generatePassword($timestamp),
            'Timestamp' => $timestamp,
            'CheckoutRequestID' => $checkoutId,
        ];
        $res = $this->request('POST', '/mpesa/stkpushquery/v1/query', [
            'Authorization: Bearer ' . $this->accessToken(),
            'Content-Type: application/json',
        ], json_encode($payload));
        $data = json_decode($res['body'], true);
        return is_array($data) ? $data : ['error' => $res['body']];
    }

    private function request(string $method, string $path, array $headers, ?string $body): array
    {
        $url = rtrim($this->config['base_url'], '/') . $path;
        if ($this->transport !== null) {
            return ($this->transport)($method, $url, $headers, $body);
        }
        $ch = curl_init($url);
        curl_setopt_array($ch, [
            CURLOPT_CUSTOMREQUEST => $method,
            CURLOPT_HTTPHEADER => $headers,
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_TIMEOUT => (int) ($this->config['timeout'] ?? 30),
        ]);
        if ($body !== null) {
            curl_setopt($ch, CURLOPT_POSTFIELDS, $body);
        }
        $raw = curl_exec($ch);
        $status = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
        $err = curl_error($ch);
        curl_close($ch);
        if ($raw === false) {
            throw new RuntimeException('Daraja request failed: ' . $err);
        }
        return ['status' => $status, 'body' => (string) $raw];
    }
}

/** Pure parser for Daraja STK callback payloads. */
final class DarajaCallback
{
    /**
     * @return array{checkout_id:?string,result_code:?int,receipt:?string,amount:?int,phone:?string}
     */
    public static function parse(string $rawJson): array
    {
        $j = json_decode($rawJson, true);
        $cb = $j['Body']['stkCallback'] ?? null;
        if (!is_array($cb)) {
            return ['checkout_id' => null, 'result_code' => null, 'receipt' => null, 'amount' => null, 'phone' => null];
        }
        $meta = [];
        foreach (($cb['CallbackMetadata']['Item'] ?? []) as $item) {
            if (isset($item['Name'])) {
                $meta[$item['Name']] = $item['Value'] ?? null;
            }
        }
        return [
            'checkout_id' => isset($cb['CheckoutRequestID']) ? (string) $cb['CheckoutRequestID'] : null,
            'result_code' => isset($cb['ResultCode']) ? (int) $cb['ResultCode'] : null,
            'receipt' => isset($meta['MpesaReceiptNumber']) ? (string) $meta['MpesaReceiptNumber'] : null,
            'amount' => isset($meta['Amount']) ? (int) round((float) $meta['Amount']) : null,
            'phone' => isset($meta['PhoneNumber']) ? (string) $meta['PhoneNumber'] : null,
        ];
    }
}
